import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import { apiRateLimiter } from './middleware/rateLimit';
import { requestLogger } from './middleware/requestLogger';
import { apiRouter } from './routes';

/**
 * Builds the Express application. Kept separate from `server.ts` so tests can
 * exercise the exact production middleware stack with Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  // Security headers, strict CORS, request IDs + structured request logging.
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(requestLogger);

  // Body/cookie parsing with tight limits.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // API routes.
  app.use('/api', apiRateLimiter);
  app.use('/api', apiRouter);

  // 404 + centralized error handling must be last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
