import type { HealthStatus } from '../../shared/api';

export const getHealthStatus = (): HealthStatus => ({
  status: 'ok',
  service: 'campushub-backend',
  timestamp: new Date().toISOString(),
});
