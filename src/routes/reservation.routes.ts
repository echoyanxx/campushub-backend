import { Router } from 'express';
import {
  cancelReservation,
  createReservation,
  getReservationsByUser,
} from '../controllers/reservation.controller';
import { requireReservationAuth, requireReservationHistoryOwner } from '../middleware/auth';

const router = Router();

router.post('/reservations', requireReservationAuth, createReservation);
router.get('/reservations/me', requireReservationAuth, getReservationsByUser);
router.get(
  '/reservations/user/:userId',
  requireReservationAuth,
  requireReservationHistoryOwner,
  getReservationsByUser,
);
router.patch('/reservations/:id/cancel', requireReservationAuth, cancelReservation);

export default router;
