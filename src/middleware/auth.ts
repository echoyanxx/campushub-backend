import { createHmac, timingSafeEqual } from 'node:crypto';
import { TextDecoder } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { ErrorResponse } from '../../shared/api';
import { getEnv } from '../config/env';
import { identifierSchema } from '../validation/reservation.validation';

export interface AuthLocals {
  userId: string;
}

const jwtHeaderSchema = z.strictObject({
  alg: z.literal('HS256'),
  typ: z.literal('JWT').optional(),
});

const jwtClaimsSchema = z.object({
  sub: identifierSchema,
  iss: z.literal('campushub'),
  aud: z.literal('campushub-api'),
  exp: z.int().positive(),
  nbf: z.int().nonnegative().optional(),
});

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const decodeSegment = (segment: string): Buffer => {
  const bytes = Buffer.from(segment, 'base64url');
  if (bytes.toString('base64url') !== segment) throw new SyntaxError('Invalid token encoding.');
  return bytes;
};

const verifyToken = (token: string, key: Buffer): string | undefined => {
  if (token.length > 4096) return undefined;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part: string): boolean => part.length === 0)) {
    return undefined;
  }
  const [header, claims, signature] = parts;

  try {
    const provided = decodeSegment(signature);
    const expected = createHmac('sha256', key).update(`${header}.${claims}`).digest();
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return undefined;
    }

    jwtHeaderSchema.parse(JSON.parse(utf8.decode(decodeSegment(header))));
    const payload = jwtClaimsSchema.parse(JSON.parse(utf8.decode(decodeSegment(claims))));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now || (payload.nbf ?? 0) > now) return undefined;
    return payload.sub.toLowerCase();
  } catch (error: unknown) {
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof z.ZodError) {
      return undefined;
    }
    throw error;
  }
};

export const requireReservationAuth = (
  req: Request,
  res: Response<ErrorResponse, AuthLocals>,
  next: NextFunction,
): void => {
  res.set('Cache-Control', 'no-store');
  const secret = getEnv().JWT_SECRET ?? '';
  const key = Buffer.from(secret, 'base64url');
  if (key.length !== 32 || key.toString('base64url') !== secret) {
    res
      .status(503)
      .json({ code: 'AUTH_UNAVAILABLE', message: 'Reservation sign-in is unavailable.' });
    return;
  }

  const bearer = /^Bearer ([^\s,]+)$/i.exec(req.get('Authorization') ?? '');
  const userId = bearer ? verifyToken(bearer[1], key) : undefined;
  if (!userId) {
    res.set('WWW-Authenticate', 'Bearer');
    res
      .status(401)
      .json({ code: 'UNAUTHORIZED', message: 'A valid reservation access token is required.' });
    return;
  }

  res.locals.userId = userId;
  next();
};

export const requireReservationHistoryOwner = (
  req: Request<{ userId: string }>,
  res: Response<ErrorResponse, AuthLocals>,
  next: NextFunction,
): void => {
  if (identifierSchema.parse(req.params.userId).toLowerCase() !== res.locals.userId) {
    res
      .status(403)
      .json({ code: 'FORBIDDEN', message: 'You may only read your own reservations.' });
    return;
  }
  next();
};
