import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

export type DatabaseStatus =
  | 'connected'
  | 'connecting'
  | 'disconnecting'
  | 'disconnected'
  | 'not_configured';

const READY_STATE_TO_STATUS: Record<number, DatabaseStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

export function getDatabaseStatus(): DatabaseStatus {
  if (!env.MONGODB_URI) return 'not_configured';
  return READY_STATE_TO_STATUS[mongoose.connection.readyState] ?? 'disconnected';
}

/** True only while the Mongoose connection is fully open and usable. */
export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Connects to MongoDB when MONGODB_URI is configured. In local development the
 * URI is optional so the API (and /api/health) can start before a database is
 * provisioned. Production configuration requires MONGODB_URI at boot.
 */
export async function connectToDatabase(): Promise<void> {
  if (!env.MONGODB_URI) {
    logger.warn(
      'MONGODB_URI is not configured. The API will run without a database connection until it is set.',
    );
    return;
  }

  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('connected', () => logger.info('MongoDB connection established'));
    mongoose.connection.on('disconnected', () => logger.warn('MongoDB connection lost'));
    mongoose.connection.on('error', (error: unknown) => logger.error({ err: error }, 'MongoDB connection error'));
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    logger.error(
      { err: error },
      'Initial MongoDB connection failed. The API will keep running in degraded mode.',
    );
  }
}

export async function disconnectFromDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
}
