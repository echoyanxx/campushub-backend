import { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ServiceError, ServiceErrorCode } from '../errors/service-error';
import type { ErrorResponse } from '../../shared/api';

const serviceErrorStatuses: Record<ServiceErrorCode, number> = {
  INVALID_TIME_RANGE: 400,
  INVALID_CURSOR: 400,
  RESOURCE_NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  RESERVATION_NOT_FOUND: 404,
  DOUBLE_BOOKING: 409,
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req: Request,
  res: Response<ErrorResponse>,
  next: NextFunction,
): void => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ServiceError) {
    res.status(serviceErrorStatuses[error.code]).json({ code: error.code, message: error.message });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      code: 'INVALID_REQUEST',
      message: error.issues[0]?.message ?? 'Invalid request.',
    });
    return;
  }

  if (error instanceof Error && 'type' in error) {
    switch (error.type) {
      case 'entity.parse.failed':
        res.status(400).json({ code: 'INVALID_JSON', message: 'Request body must be valid JSON.' });
        return;
      case 'entity.too.large':
        res.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' });
        return;
      case 'encoding.unsupported':
      case 'charset.unsupported':
        res
          .status(415)
          .json({ code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request encoding.' });
        return;
      case 'request.size.invalid':
      case 'request.aborted':
        res.status(400).json({ code: 'INVALID_REQUEST', message: 'Request body was incomplete.' });
        return;
    }
  }

  if (error instanceof URIError && 'status' in error && error.status === 400) {
    res.status(400).json({ code: 'INVALID_REQUEST', message: 'Request path is invalid.' });
    return;
  }

  res.status(500).json({ code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error.' });
};
