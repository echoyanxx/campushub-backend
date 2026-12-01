import { Request, Response } from 'express';
import { listResources } from '../services/resource.service';
import type { ErrorResponse, Resource, ResourceQuery } from '../../shared/api';
import { resourceQuerySchema } from '../validation/reservation.validation';
import type { InputLocals } from '../middleware/sanitize';

export const getResources = async (
  _req: Request,
  res: Response<Resource[] | ErrorResponse, InputLocals>,
): Promise<void> => {
  const filters: ResourceQuery = resourceQuerySchema.parse(res.locals.requestQuery);
  const resources = await listResources(filters);
  res.status(200).json(resources);
};
