import type { Reservation } from '../../../shared/api';

export const activeReservations = (reservations: Reservation[]): Reservation[] =>
  reservations
    .filter(
      (reservation: Reservation): boolean =>
        reservation.status === 'PENDING' || reservation.status === 'CONFIRMED',
    )
    .sort(
      (left: Reservation, right: Reservation): number =>
        Date.parse(left.startTime) - Date.parse(right.startTime) || left.id.localeCompare(right.id),
    );
