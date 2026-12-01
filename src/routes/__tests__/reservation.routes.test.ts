import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import supertest from 'supertest';
import { app } from '../../app';
import * as env from '../../config/env';
import Reservation from '../../models/Reservation.model';
import Resource from '../../models/Resource.model';
import User from '../../models/User';
import type { CreateReservationRequest, ReservationStatus } from '../../../shared/api';

interface HttpResult {
  status: number;
  body: unknown;
}

const studentId = new Types.ObjectId();
const otherStudentId = new Types.ObjectId();
const roomId = new Types.ObjectId();
const otherRoomId = new Types.ObjectId();
const equipmentId = new Types.ObjectId();
const labId = new Types.ObjectId();
const missingId = new Types.ObjectId().toString();

const bearer = (
  userId: string,
  claims: Record<string, unknown> = {},
  key: Buffer = Buffer.from(env.getEnv().JWT_SECRET ?? '', 'base64url'),
  alg: string = 'HS256',
): string => {
  const header = Buffer.from(JSON.stringify({ alg, typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      sub: userId,
      iss: 'campushub',
      aud: 'campushub-api',
      exp: Math.floor(Date.now() / 1000) + 60,
      ...claims,
    }),
  ).toString('base64url');
  const signature = createHmac('sha256', key).update(`${header}.${body}`).digest('base64url');
  return `Bearer ${header}.${body}.${signature}`;
};

const asObject = (value: unknown): Record<string, unknown> => {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
};

const asList = (value: unknown): Record<string, unknown>[] => {
  assert.ok(Array.isArray(value));
  return value.map((item: unknown): Record<string, unknown> => asObject(item));
};

const request = async (
  path: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: unknown,
  authorization: string | null = path.startsWith('/reservations')
    ? bearer(studentId.toString())
    : null,
): Promise<HttpResult> => {
  const client = supertest(app);
  const url = `/api/v1${path}`;
  const pendingRequest =
    method === 'POST' ? client.post(url) : method === 'PATCH' ? client.patch(url) : client.get(url);
  if (authorization) pendingRequest.set('Authorization', authorization);
  if (body !== undefined) {
    pendingRequest.set('Content-Type', 'application/json').send(JSON.stringify(body));
  }
  const response = await pendingRequest;
  const result: unknown = response.body;
  return { status: response.status, body: result };
};

const input = (overrides: Partial<CreateReservationRequest> = {}): CreateReservationRequest => ({
  resourceId: roomId.toString(),
  startTime: '2026-11-02T10:00:00Z',
  endTime: '2026-11-02T11:00:00Z',
  ...overrides,
});

const seedBooking = async (
  status: ReservationStatus = 'PENDING',
  userId: Types.ObjectId = studentId,
): Promise<string> => {
  const booking = await Reservation.create({
    resourceId: roomId,
    userId,
    startTime: new Date('2026-11-02T10:00:00Z'),
    endTime: new Date('2026-11-02T11:00:00Z'),
    status,
  });
  return booking._id.toString();
};

beforeEach(async (): Promise<void> => {
  await Resource.insertMany([
    { _id: roomId, name: 'A Room', type: 'ROOM', isAvailable: true, location: 'Library' },
    { _id: otherRoomId, name: 'B Room', type: 'ROOM', isAvailable: false, location: 'Library' },
    { _id: equipmentId, name: 'C Camera', type: 'EQUIPMENT', isAvailable: true, location: 'Media' },
    { _id: labId, name: 'D Lab', type: 'LAB', isAvailable: false, location: 'Science' },
  ]);
  await User.insertMany([
    { _id: studentId, name: 'Student One', email: 'student-one@example.test' },
    { _id: otherStudentId, name: 'Student Two', email: 'student-two@example.test' },
  ]);
});

describe('resource retrieval and existing health endpoint', (): void => {
  it('returns a structured 500 without exposing internal errors', async (): Promise<void> => {
    jest.spyOn(Resource, 'find').mockImplementation((): never => {
      throw new Error('Internal database failure details');
    });

    const result = await request('/resources');
    assert.equal(result.status, 500);
    assert.deepEqual(result.body, {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error.',
    });
  });

  it('keeps the health endpoint working', async (): Promise<void> => {
    const result = await request('/health');
    assert.equal(result.status, 200);
    assert.equal(asObject(result.body).status, 'ok');
  });

  it('lists resources sorted by name with the documented fields', async (): Promise<void> => {
    const result = await request('/resources');
    assert.equal(result.status, 200);
    const resources = asList(result.body);
    assert.deepEqual(
      resources.map((item): unknown => item.name),
      ['A Room', 'B Room', 'C Camera', 'D Lab'],
    );
    assert.deepEqual(Object.keys(resources[0]).sort(), [
      'id',
      'isAvailable',
      'location',
      'name',
      'type',
    ]);
  });

  for (const [query, expectedNames] of [
    ['type=ROOM', ['A Room', 'B Room']],
    ['type=ROOM&%24comment=ignored', ['A Room', 'B Room']],
    ['type=EQUIPMENT', ['C Camera']],
    ['type=LAB', ['D Lab']],
    ['isAvailable=true', ['A Room', 'C Camera']],
    ['isAvailable=false', ['B Room', 'D Lab']],
    ['type=ROOM&isAvailable=false', ['B Room']],
    ['type=LAB&isAvailable=true', []],
    ['type=%20ROOM%20&isAvailable=true', ['A Room']],
  ] as const) {
    it(`filters resources using ${query}`, async (): Promise<void> => {
      const result = await request(`/resources?${query}`);
      assert.equal(result.status, 200);
      assert.deepEqual(
        asList(result.body).map((item): unknown => item.name),
        expectedNames,
      );
    });
  }

  for (const query of [
    'type=OTHER',
    'type=',
    'isAvailable=1',
    'isAvailable=',
    'type=ROOM&type=LAB',
    'isAvailable=true&isAvailable=false',
    'unknown=value',
  ]) {
    it(`rejects invalid filters: ${query}`, async (): Promise<void> => {
      const result = await request(`/resources?${query}`);
      assert.equal(result.status, 400);
      assert.equal(asObject(result.body).code, 'INVALID_REQUEST');
    });
  }
});

describe('reservation creation', (): void => {
  it('creates, lists, rejects a conflict, cancels, and rebooks through HTTP', async (): Promise<void> => {
    const created = await request('/reservations', 'POST', input());
    assert.equal(created.status, 201);
    const booking = asObject(created.body);
    assert.equal(typeof booking.id, 'string');

    const history = await request(`/reservations/user/${studentId}`);
    assert.equal(history.status, 200);
    assert.deepEqual(history.body, { reservations: [booking], nextCursor: null });

    const conflict = await request('/reservations', 'POST', input());
    assert.equal(conflict.status, 409);
    assert.deepEqual(conflict.body, {
      code: 'DOUBLE_BOOKING',
      message: 'Resource is already reserved for this time slot.',
    });
    assert.equal(await Reservation.countDocuments(), 1);

    const cancelled = await request(`/reservations/${booking.id}/cancel`, 'PATCH');
    assert.equal(cancelled.status, 200);
    assert.deepEqual(cancelled.body, { ...booking, status: 'CANCELLED' });

    const replacement = await request('/reservations', 'POST', input());
    assert.equal(replacement.status, 201);
    assert.notEqual(asObject(replacement.body).id, booking.id);
    const finalHistory = await request(`/reservations/user/${studentId}`);
    assert.equal(finalHistory.status, 200);
    assert.deepEqual(
      asList(asObject(finalHistory.body).reservations)
        .map((item: Record<string, unknown>): unknown => item.status)
        .sort(),
      ['CANCELLED', 'PENDING'],
    );
  });

  it('creates a pending reservation with stable public fields', async (): Promise<void> => {
    const result = await request('/reservations', 'POST', input());
    assert.equal(result.status, 201);
    const reservation = asObject(result.body);
    assert.equal(reservation.status, 'PENDING');
    assert.equal(reservation.resourceId, roomId.toString());
    assert.equal(reservation.userId, studentId.toString());
    assert.equal(reservation.startTime, '2026-11-02T10:00:00.000Z');
    assert.equal(reservation.endTime, '2026-11-02T11:00:00.000Z');
    assert.deepEqual(Object.keys(reservation).sort(), [
      'endTime',
      'id',
      'resourceId',
      'startTime',
      'status',
      'userId',
    ]);
  });

  for (const status of ['PENDING', 'CONFIRMED'] as const) {
    for (const [startTime, endTime] of [
      ['2026-11-02T09:30:00Z', '2026-11-02T10:30:00Z'],
      ['2026-11-02T10:30:00Z', '2026-11-02T11:30:00Z'],
      ['2026-11-02T10:15:00Z', '2026-11-02T10:45:00Z'],
      ['2026-11-02T09:00:00Z', '2026-11-02T12:00:00Z'],
      ['2026-11-02T10:00:00Z', '2026-11-02T11:00:00Z'],
      ['2026-11-02T09:00:00Z', '2026-11-02T10:00:00.001Z'],
      ['2026-11-02T10:59:59.999Z', '2026-11-02T12:00:00Z'],
    ]) {
      it(`rejects overlap ${startTime}–${endTime} with ${status}`, async (): Promise<void> => {
        await seedBooking(status, otherStudentId);
        const result = await request('/reservations', 'POST', input({ startTime, endTime }));
        assert.equal(result.status, 409);
        assert.equal(asObject(result.body).code, 'DOUBLE_BOOKING');
        assert.equal(await Reservation.countDocuments(), 1);
      });
    }
  }

  for (const [startTime, endTime] of [
    ['2026-11-02T09:00:00Z', '2026-11-02T10:00:00Z'],
    ['2026-11-02T11:00:00Z', '2026-11-02T12:00:00Z'],
    ['2026-11-02T09:59:59.999Z', '2026-11-02T10:00:00Z'],
    ['2026-11-02T11:00:00Z', '2026-11-02T11:00:00.001Z'],
  ]) {
    it(`allows an adjacent booking ${startTime}–${endTime}`, async (): Promise<void> => {
      await seedBooking();
      const result = await request('/reservations', 'POST', input({ startTime, endTime }));
      assert.equal(result.status, 201);
    });
  }

  it('compares timestamps by instant across timezone offsets', async (): Promise<void> => {
    await seedBooking();
    const result = await request(
      '/reservations',
      'POST',
      input({
        startTime: '2026-11-02T02:30:00-08:00',
        endTime: '2026-11-02T03:30:00-08:00',
      }),
    );
    assert.equal(result.status, 409);
  });

  it('allows an overlapping time on a different resource', async (): Promise<void> => {
    await seedBooking();
    const result = await request(
      '/reservations',
      'POST',
      input({ resourceId: equipmentId.toString() }),
    );
    assert.equal(result.status, 201);
  });

  it('ignores cancelled bookings during conflict checks', async (): Promise<void> => {
    await seedBooking('CANCELLED');
    const result = await request('/reservations', 'POST', input());
    assert.equal(result.status, 201);
  });

  it('creates exactly one booking under simultaneous requests', async (): Promise<void> => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (): Promise<HttpResult> =>
        request('/reservations', 'POST', input()),
      ),
    );
    assert.equal(results.filter((result): boolean => result.status === 201).length, 1);
    assert.equal(results.filter((result): boolean => result.status === 409).length, 7);
    assert.equal(await Reservation.countDocuments(), 1);
  });

  const invalidBodies: unknown[] = [
    null,
    [],
    {},
    input({ resourceId: 'invalid' }),
    { ...input(), resourceId: { value: roomId.toString() } },
    input({ startTime: 'not-a-date' }),
    input({ startTime: '2026-02-30T10:00:00Z' }),
    input({ startTime: '2026-11-02T10:00:00' }),
    input({ endTime: '2026-11-02T10:00:00Z' }),
    input({ endTime: '2026-11-02T09:00:00Z' }),
    { ...input(), status: 'CONFIRMED' },
    { ...input(), userId: 123 },
  ];

  for (const field of ['resourceId', 'startTime', 'endTime'] as const) {
    it(`rejects a missing ${field} with a structured validation error`, async (): Promise<void> => {
      const body: Partial<CreateReservationRequest> = input();
      delete body[field];
      const result = await request('/reservations', 'POST', body);
      assert.equal(result.status, 400);
      assert.equal(asObject(result.body).code, 'INVALID_REQUEST');
      assert.equal(typeof asObject(result.body).message, 'string');
      assert.equal(await Reservation.countDocuments(), 0);
    });
  }

  invalidBodies.forEach((body: unknown, index: number): void => {
    it(`rejects invalid payload ${index + 1} without inserting`, async (): Promise<void> => {
      const result = await request('/reservations', 'POST', body);
      assert.equal(result.status, 400);
      assert.equal(typeof asObject(result.body).code, 'string');
      assert.equal(await Reservation.countDocuments(), 0);
    });
  });

  it('returns 404 for a missing resource', async (): Promise<void> => {
    const result = await request('/reservations', 'POST', input({ resourceId: missingId }));
    assert.equal(result.status, 404);
    assert.equal(asObject(result.body).code, 'RESOURCE_NOT_FOUND');
    assert.equal(await Reservation.countDocuments(), 0);
  });

  it('returns 404 for a token subject without a user record', async (): Promise<void> => {
    const result = await request('/reservations', 'POST', input(), bearer(missingId));
    assert.equal(result.status, 404);
    assert.equal(asObject(result.body).code, 'USER_NOT_FOUND');
    assert.equal(await Reservation.countDocuments(), 0);
  });

  it('returns structured errors for malformed JSON', async (): Promise<void> => {
    const response = await supertest(app)
      .post('/api/v1/reservations')
      .set('Content-Type', 'application/json')
      .send('{');
    const body: unknown = response.body;
    assert.equal(response.status, 400);
    assert.equal(asObject(body).code, 'INVALID_JSON');
  });
});

describe('user reservation history', (): void => {
  it('includes every status, excludes other users, and sorts chronologically', async (): Promise<void> => {
    await seedBooking('PENDING');
    const confirmed = await seedBooking('CONFIRMED');
    await Reservation.updateOne(
      { _id: confirmed },
      { $set: { startTime: new Date('2026-11-02T08:00:00Z') } },
    );
    await seedBooking('CANCELLED');
    await seedBooking('PENDING', otherStudentId);
    const result = await request(`/reservations/user/${studentId}`);
    assert.equal(result.status, 200);
    const bookings = asList(asObject(result.body).reservations);
    assert.equal(bookings.length, 3);
    assert.ok(bookings.every((booking): boolean => booking.userId === studentId.toString()));
    assert.deepEqual(
      bookings.map((booking): unknown => booking.status),
      ['CONFIRMED', 'PENDING', 'CANCELLED'],
    );
  });

  it('returns an empty list when a user has no bookings', async (): Promise<void> => {
    const result = await request('/reservations/me');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { reservations: [], nextCursor: null });
  });

  it('rejects an invalid user identifier', async (): Promise<void> => {
    const result = await request('/reservations/user/invalid');
    assert.equal(result.status, 400);
  });
});

describe('reservation security boundaries', (): void => {
  it('requires a bearer token on every reservation route', async (): Promise<void> => {
    const id = await seedBooking();
    for (const [path, method] of [
      ['/reservations', 'POST'],
      ['/reservations/me', 'GET'],
      [`/reservations/user/${studentId}`, 'GET'],
      [`/reservations/${id}/cancel`, 'PATCH'],
    ] as const) {
      const result = await request(path, method, undefined, null);
      assert.equal(result.status, 401);
      assert.equal(asObject(result.body).code, 'UNAUTHORIZED');
    }
    assert.equal((await Reservation.findById(id).orFail().exec()).status, 'PENDING');
    assert.equal(await Reservation.countDocuments(), 1);
  });

  it('rejects malformed tokens and enforces the signature and claims', async (): Promise<void> => {
    const subject = studentId.toString();
    const now = Math.floor(Date.now() / 1000);
    const invalid = [
      'Basic invalid',
      'Bearer invalid',
      `Bearer ${'a'.repeat(4097)}`,
      'Bearer a..a',
      'Bearer a.a.=',
      'Bearer a.a.a',
      bearer(subject, {}, randomBytes(32)),
      bearer(subject, {}, undefined, 'HS512'),
      bearer(subject, { iss: 'other' }),
      bearer(subject, { aud: 'other' }),
      bearer(subject, { sub: 'invalid' }),
      bearer(subject, { exp: now }),
      bearer(subject, { nbf: now + 60 }),
    ];
    for (const authorization of invalid) {
      const result = await request('/reservations/me', 'GET', undefined, authorization);
      assert.equal(result.status, 401);
    }
  });

  it('fails closed if the verification key is missing or malformed', async (): Promise<void> => {
    const configured = env.getEnv();
    const authorization = bearer(studentId.toString());
    const getEnv = jest.spyOn(env, 'getEnv');
    getEnv.mockReturnValueOnce({ ...configured, JWT_SECRET: undefined });
    getEnv.mockReturnValueOnce({ ...configured, JWT_SECRET: `${configured.JWT_SECRET}=` });
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await request('/reservations/me', 'GET', undefined, authorization);
      assert.equal(result.status, 503);
      assert.equal(asObject(result.body).code, 'AUTH_UNAVAILABLE');
    }
  });

  it('does not allow cross-user listing or cancellation', async (): Promise<void> => {
    const otherBooking = await seedBooking('CONFIRMED', otherStudentId);
    const history = await request(`/reservations/user/${otherStudentId}`);
    assert.equal(history.status, 403);
    assert.equal(asObject(history.body).code, 'FORBIDDEN');
    const cancelled = await request(`/reservations/${otherBooking}/cancel`, 'PATCH');
    const missing = await request(`/reservations/${missingId}/cancel`, 'PATCH');
    assert.equal(cancelled.status, 404);
    assert.deepEqual(cancelled.body, missing.body);
    assert.equal((await Reservation.findById(otherBooking).orFail().exec()).status, 'CONFIRMED');
  });

  it('rejects client-supplied owners and strips operator-shaped keys before validation', async (): Promise<void> => {
    const override = await request('/reservations', 'POST', {
      ...input(),
      userId: otherStudentId.toString(),
    });
    assert.equal(override.status, 400);
    assert.equal(await Reservation.countDocuments(), 0);
    const created = await request('/reservations', 'POST', {
      ...input(),
      $comment: 'ignored',
      'status.value': 'ignored',
    });
    assert.equal(created.status, 201);
    assert.equal(asObject(created.body).userId, studentId.toString());
    assert.equal(asObject(created.body).status, 'PENDING');
  });

  it('paginates by the stable owner-scoped cursor and validates page parameters', async (): Promise<void> => {
    const firstId = await seedBooking();
    const secondId = await seedBooking('CANCELLED');
    const foreignId = await seedBooking('CONFIRMED', otherStudentId);
    const first = await request('/reservations/me?limit=1');
    assert.equal(first.status, 200);
    assert.equal(asObject(first.body).nextCursor, firstId);
    assert.equal(asList(asObject(first.body).reservations)[0].id, firstId);
    const second = await request(`/reservations/me?limit=1&after=${firstId}`);
    assert.equal(second.status, 200);
    assert.equal(asObject(second.body).nextCursor, null);
    assert.equal(asList(asObject(second.body).reservations)[0].id, secondId);
    const foreign = await request(`/reservations/me?after=${foreignId}`);
    assert.equal(foreign.status, 400);
    assert.equal(asObject(foreign.body).code, 'INVALID_CURSOR');
    for (const query of ['limit=101', 'limit=1&limit=2']) {
      const invalid = await request(`/reservations/me?${query}`);
      assert.equal(invalid.status, 400);
    }
  });

  it('returns client errors for request body limits, media, and malformed paths', async (): Promise<void> => {
    const oversized = await request('/reservations', 'POST', { resourceId: 'x'.repeat(110_000) });
    assert.equal(oversized.status, 413);
    assert.equal(asObject(oversized.body).code, 'PAYLOAD_TOO_LARGE');
    const unsupported = await supertest(app)
      .post('/api/v1/reservations')
      .set('Content-Type', 'application/json; charset=iso-8859-1')
      .send('{}');
    assert.equal(unsupported.status, 415);
    assert.equal(asObject(unsupported.body).code, 'UNSUPPORTED_MEDIA_TYPE');
    const malformed = await request('/reservations/user/%');
    assert.equal(malformed.status, 400);
    assert.equal(asObject(malformed.body).code, 'INVALID_REQUEST');
  });
});

describe('reservation cancellation', (): void => {
  for (const status of ['PENDING', 'CONFIRMED', 'CANCELLED'] as const) {
    it(`cancels a ${status} booking and immediately allows rebooking`, async (): Promise<void> => {
      const id = await seedBooking(status);
      const result = await request(`/reservations/${id}/cancel`, 'PATCH');
      assert.equal(result.status, 200);
      assert.equal(asObject(result.body).id, id);
      assert.equal(asObject(result.body).status, 'CANCELLED');
      assert.equal((await Reservation.findById(id).orFail().exec()).status, 'CANCELLED');
      const replacement = await request('/reservations', 'POST', input());
      assert.equal(replacement.status, 201);
    });
  }

  it('handles repeated concurrent cancellations safely', async (): Promise<void> => {
    const id = await seedBooking();
    const results = await Promise.all(
      Array.from({ length: 4 }, (): Promise<HttpResult> =>
        request(`/reservations/${id}/cancel`, 'PATCH'),
      ),
    );
    for (const result of results) {
      assert.equal(result.status, 200);
      assert.equal(asObject(result.body).status, 'CANCELLED');
    }
    assert.equal(await Reservation.countDocuments(), 1);
  });

  it('returns 404 for a missing reservation', async (): Promise<void> => {
    const result = await request(`/reservations/${missingId}/cancel`, 'PATCH');
    assert.equal(result.status, 404);
    assert.equal(asObject(result.body).code, 'RESERVATION_NOT_FOUND');
  });

  it('returns 400 for an invalid reservation identifier', async (): Promise<void> => {
    const result = await request('/reservations/invalid/cancel', 'PATCH');
    assert.equal(result.status, 400);
  });
});
