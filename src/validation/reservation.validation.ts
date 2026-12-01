import { z } from 'zod';

export const identifierSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid MongoDB identifier.');

export const createReservationSchema = z
  .object({
    resourceId: identifierSchema,
    startTime: z.iso.datetime({ offset: true }),
    endTime: z.iso.datetime({ offset: true }),
  })
  .strict();

export const reservationPageSchema = z.strictObject({
  after: identifierSchema.optional(),
  limit: z
    .string()
    .regex(/^[1-9]\d{0,2}$/)
    .transform(Number)
    .pipe(z.int().max(100))
    .prefault('50'),
});

export const resourceQuerySchema = z
  .object({
    type: z
      .string()
      .trim()
      .pipe(z.enum(['ROOM', 'EQUIPMENT', 'LAB']))
      .optional(),
    isAvailable: z
      .enum(['true', 'false'])
      .transform((value: string): boolean => value === 'true')
      .optional(),
  })
  .strict();
