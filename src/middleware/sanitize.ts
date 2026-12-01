import type { NextFunction, Request, Response } from 'express';

export interface InputLocals {
  requestQuery: unknown;
}

const stripOperatorKeys = (input: unknown): unknown => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input;

  // The API accepts flat scalar fields. Nested objects and arrays fail the Zod schemas.
  return Object.fromEntries(
    Object.entries(input).filter(
      ([key]: [string, unknown]): boolean =>
        !key.startsWith('$') &&
        !key.includes('.') &&
        !key.includes('[') &&
        !key.includes(']') &&
        !['__proto__', 'constructor', 'prototype'].includes(key),
    ),
  );
};

export const sanitizeRequest = (
  req: Request<Record<string, string>, unknown, unknown>,
  res: Response<unknown, InputLocals>,
  next: NextFunction,
): void => {
  req.body = stripOperatorKeys(req.body);
  // Express 5 exposes req.query as a getter.
  res.locals.requestQuery = stripOperatorKeys(req.query);
  next();
};
