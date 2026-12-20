import { Router } from 'express';
import { authRouter } from './auth.routes';
import { aiRouter } from './ai.routes';
import { analyticsRouter } from './analytics.routes';
import { financeRouter } from './finance.routes';
import { healthRouter } from './health.routes';
import { importRouter } from './import.routes';
import { transactionRouter } from './transaction.routes';
import { workspaceRouter } from './workspace.routes';

/**
 * Root API router mounted at `/api`.
 *
 * Upcoming milestones mount their routers here:
 *   - Milestone 5: ai
 */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/workspaces', workspaceRouter);
apiRouter.use('/transactions', transactionRouter);
apiRouter.use('/finance', financeRouter);
apiRouter.use('/imports', importRouter);
apiRouter.use('/ai', aiRouter);
apiRouter.use('/analytics', analyticsRouter);
