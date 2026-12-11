import type { Request, Response } from 'express';
import type { HealthStatus } from '../../shared/api';
import { getHealthStatus } from '../services/health.service';

export const getHealth = (_req: Request, res: Response<HealthStatus>): void => {
  const healthStatus = getHealthStatus();
  res.status(200).json(healthStatus);
};
