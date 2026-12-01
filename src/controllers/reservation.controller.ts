import { Request, Response } from 'express';
import {
  cancelReservation as cancelReservationService,
  createReservation as createReservationService,
  getReservationsByUser as getReservationsByUserService,
} from '../services/reservation.service';
import type {
  CreateReservationRequest,
  ErrorResponse,
  Reservation,
  ReservationPage,
} from '../../shared/api';
import type { AuthLocals } from '../middleware/auth';
import type { InputLocals } from '../middleware/sanitize';
import {
  createReservationSchema,
  identifierSchema,
  reservationPageSchema,
} from '../validation/reservation.validation';

export const createReservation = async (
  req: Request<Record<string, string>, Reservation | ErrorResponse, unknown>,
  res: Response<Reservation | ErrorResponse, AuthLocals>,
): Promise<void> => {
  const input: CreateReservationRequest = createReservationSchema.parse(req.body);
  const reservation = await createReservationService({ ...input, userId: res.locals.userId });
  res.status(201).json(reservation);
};

export const getReservationsByUser = async (
  _req: Request,
  res: Response<ReservationPage | ErrorResponse, AuthLocals & InputLocals>,
): Promise<void> => {
  const page = reservationPageSchema.parse(res.locals.requestQuery);
  const reservations = await getReservationsByUserService(res.locals.userId, page);
  res.status(200).json(reservations);
};

export const cancelReservation = async (
  req: Request<{ id: string }, Reservation | ErrorResponse, unknown>,
  res: Response<Reservation | ErrorResponse, AuthLocals>,
): Promise<void> => {
  const id: string = identifierSchema.parse(req.params.id);
  const reservation = await cancelReservationService(id, res.locals.userId);
  res.status(200).json(reservation);
};
