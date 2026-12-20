import type { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db';
import { env } from '../config/env';
import { sendSuccess } from '../utils/apiResponse';

/**
 * Liveness/readiness probe used by Render and the frontend status indicator.
 * Always returns 200 while the process is serving; `db` reports the current
 * database connection state.
 */
export function getHealth(_req: Request, res: Response): void {
  sendSuccess(res, {
    status: 'ok',
    db: getDatabaseStatus(),
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
