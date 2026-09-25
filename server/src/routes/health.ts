import express, { Request, Response } from 'express';
import { pingDatabase } from '../database/connection';
import { config } from '../config/environment';

export const healthRouter = express.Router();

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  timestamp: string;
  version: string;
  uptimeSeconds: number;
  environment: string;
  database: {
    status: 'connected' | 'disconnected';
    latencyMs?: number;
    error?: string;
  };
}

/**
 * Endpoint de vérification de santé : GET /api/v1/health
 */
healthRouter.get('/health', async (req: Request, res: Response) => {
  const dbPing = await pingDatabase(2000);

  const isHealthy = dbPing.ok;
  const status: 'ok' | 'degraded' = isHealthy ? 'ok' : 'degraded';

  const response: HealthCheckResponse = {
    status,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    uptimeSeconds: Math.floor(process.uptime()),
    environment: config.env,
    database: {
      status: dbPing.ok ? 'connected' : 'disconnected',
      ...(dbPing.latencyMs !== undefined ? { latencyMs: dbPing.latencyMs } : {}),
      ...(!dbPing.ok && !config.isProduction && dbPing.error ? { error: dbPing.error } : {}),
    },
  };

  res.status(200).json(response);
});
