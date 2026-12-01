import mongoose, { ClientSession, HydratedDocument } from 'mongoose';
import { ServiceError } from '../errors/service-error';
import Reservation, { IReservation } from '../models/Reservation.model';
import Resource from '../models/Resource.model';
import User from '../models/User';
import type {
  CreateReservationRequest,
  Reservation as ReservationResponse,
  ReservationPage,
} from '../../shared/api';

interface ReservationPageOptions {
  after?: string;
  limit: number;
}

interface CreateReservationInput extends CreateReservationRequest {
  userId: string;
}

const toReservationResponse = (
  reservation: HydratedDocument<IReservation>,
): ReservationResponse => ({
  id: reservation._id.toString(),
  resourceId: reservation.resourceId.toString(),
  userId: reservation.userId.toString(),
  startTime: reservation.startTime.toISOString(),
  endTime: reservation.endTime.toISOString(),
  status: reservation.status,
});

export const getReservationsByUser = async (
  userId: string,
  { after, limit }: ReservationPageOptions,
): Promise<ReservationPage> => {
  const cursor = after
    ? await Reservation.findOne({ _id: after, userId }).select('startTime').exec()
    : null;
  if (after && !cursor) {
    throw new ServiceError('INVALID_CURSOR', 'Reservation history cursor is invalid.');
  }

  const filter = cursor
    ? {
        userId,
        $or: [
          { startTime: { $gt: cursor.startTime } },
          { startTime: cursor.startTime, _id: { $gt: cursor._id } },
        ],
      }
    : { userId };
  const results = await Reservation.find(filter)
    .sort({ startTime: 1, _id: 1 })
    .limit(limit + 1)
    .exec();
  const reservations = results.slice(0, limit).map(toReservationResponse);
  const nextCursor = results.length > limit ? reservations[limit - 1].id : null;
  return { reservations, nextCursor };
};

export const createReservation = async (
  input: CreateReservationInput,
): Promise<ReservationResponse> => {
  const { resourceId, userId, startTime, endTime } = input;
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
    throw new ServiceError('INVALID_TIME_RANGE', 'startTime must be before endTime.');
  }

  return mongoose.connection.transaction(
    async (session: ClientSession): Promise<ReservationResponse> => {
      // A real write serializes competing creations for this resource. A transaction
      // containing only the overlap read and reservation insert would allow write skew.
      const resource = await Resource.findOneAndUpdate(
        { _id: resourceId },
        { $inc: { reservationVersion: 1 } },
        { session, returnDocument: 'after' },
      ).exec();

      if (!resource) {
        throw new ServiceError('RESOURCE_NOT_FOUND', 'Resource not found.');
      }

      const user = await User.exists({ _id: userId }).session(session).exec();
      if (!user) {
        throw new ServiceError('USER_NOT_FOUND', 'User not found.');
      }

      const conflict = await Reservation.exists({
        resourceId,
        status: { $in: ['PENDING', 'CONFIRMED'] },
        startTime: { $lt: end },
        endTime: { $gt: start },
      })
        .session(session)
        .exec();

      if (conflict) {
        throw new ServiceError(
          'DOUBLE_BOOKING',
          'Resource is already reserved for this time slot.',
        );
      }

      const reservation = new Reservation({
        resourceId,
        userId,
        startTime: start,
        endTime: end,
        status: 'PENDING',
      });
      await reservation.save({ session });
      return toReservationResponse(reservation);
    },
    { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
  );
};

export const cancelReservation = async (
  id: string,
  userId: string,
): Promise<ReservationResponse> => {
  // Setting the same status again is safe, including concurrent cancellation requests.
  const reservation = await Reservation.findOneAndUpdate(
    { _id: id, userId },
    { $set: { status: 'CANCELLED' } },
    { returnDocument: 'after', runValidators: true },
  ).exec();

  if (!reservation) {
    throw new ServiceError('RESERVATION_NOT_FOUND', 'Reservation not found.');
  }

  return toReservationResponse(reservation);
};
