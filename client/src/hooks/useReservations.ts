import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelReservation, fetchUserReservations } from '../api/campushubApi';
import type { Reservation } from '../../../shared/api';
import { activeReservations } from '../utils/reservations';
import { getErrorMessage } from '../utils/errorMessage.ts';

interface ReservationState {
  reservations: Reservation[];
  loading: boolean;
  loadError: string | null;
  actionError: string | null;
  success: string | null;
  cancellingId: string | null;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
  cancel: (reservationId: string) => Promise<void>;
}

export const useReservations = (
  accessToken: string | null,
  refreshKey: number,
): ReservationState => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [revision, setRevision] = useState<number>(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const pageRequest = useRef<AbortController | null>(null);
  const pending = useRef<boolean>(false);
  const mounted = useRef<boolean>(false);

  useEffect((): (() => void) => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);

  const loadPage = useCallback(
    (after?: string): void => {
      if (!accessToken) return;
      pageRequest.current?.abort();
      const controller = new AbortController();
      pageRequest.current = controller;
      const load = async (): Promise<void> => {
        setLoading(true);
        setLoadError(null);
        try {
          const result = await fetchUserReservations(accessToken, controller.signal, after);
          if (controller.signal.aborted) return;
          const page = activeReservations(result.reservations);
          setReservations((previous: Reservation[]): Reservation[] =>
            after ? [...previous, ...page] : page,
          );
          setNextCursor(result.nextCursor);
        } catch (failure: unknown) {
          if (!controller.signal.aborted)
            setLoadError(getErrorMessage(failure, 'Unable to load your bookings.'));
        } finally {
          if (!controller.signal.aborted) {
            pageRequest.current = null;
            setLoading(false);
          }
        }
      };
      void load();
    },
    [accessToken],
  );

  useEffect((): (() => void) => {
    loadPage();
    return (): void => pageRequest.current?.abort();
  }, [loadPage, refreshKey, revision]);

  const refresh = (): void => setRevision((value: number): number => value + 1);
  const loadMore = (): void => {
    if (nextCursor && !pageRequest.current && !pending.current) loadPage(nextCursor);
  };

  const cancel = async (reservationId: string): Promise<void> => {
    if (pending.current || pageRequest.current || !accessToken) return;
    if (!reservations.some((reservation: Reservation): boolean => reservation.id === reservationId))
      return;
    pending.current = true;
    setCancellingId(reservationId);
    setActionError(null);
    setSuccess(null);
    try {
      const cancelled = await cancelReservation(reservationId, accessToken);
      if (!mounted.current) return;
      setReservations((previous: Reservation[]): Reservation[] =>
        previous.filter((reservation: Reservation): boolean => reservation.id !== cancelled.id),
      );
      setSuccess('Reservation cancelled. The time slot is now free.');
      refresh();
    } catch (failure: unknown) {
      if (mounted.current)
        setActionError(
          getErrorMessage(failure, 'Unable to cancel the reservation. Please try again.'),
        );
    } finally {
      pending.current = false;
      if (mounted.current) setCancellingId(null);
    }
  };

  return {
    reservations,
    loading,
    loadError,
    actionError,
    success,
    cancellingId,
    hasMore: nextCursor !== null,
    loadMore,
    refresh,
    cancel,
  };
};
