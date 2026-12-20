import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import {
  AIConversation,
  Budget,
  Import,
  RefreshToken,
  Transaction,
  User,
  Workspace,
} from '../../models';

const DEFAULT_TEST_MONGO_URI = 'mongodb://127.0.0.1:27017';

const ALL_MODELS = [User, Workspace, RefreshToken, Transaction, Budget, Import, AIConversation];

/**
 * Builds a unique database URI per test file so parallel Vitest workers never
 * share or drop each other's data. Override the server with TEST_MONGODB_URI
 * (for example `mongodb://127.0.0.1:27017` or an Atlas test cluster).
 */
function buildTestDatabaseUri(): string {
  const base = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_MONGO_URI;
  const dbName = `finsathi_test_${process.pid}_${randomBytes(4).toString('hex')}`;

  try {
    const url = new URL(base);
    url.pathname = `/${dbName}`;
    return url.toString();
  } catch {
    return `${base.replace(/\/+$/, '')}/${dbName}`;
  }
}

/** Connects Mongoose to a throwaway test database and builds all indexes. */
export async function connectTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  const uri = buildTestDatabaseUri();
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  } catch {
    throw new Error(
      `Could not connect to MongoDB for tests at ${uri}. ` +
        'Start MongoDB locally (mongodb://127.0.0.1:27017) or set TEST_MONGODB_URI to a reachable test server.',
    );
  }

  // Unique and TTL indexes are part of the tested behaviour, so build them
  // explicitly instead of relying on background autoIndex timing.
  await Promise.all(ALL_MODELS.map((model) => model.syncIndexes()));
}

/** Removes all documents while keeping collections and indexes intact. */
export async function clearTestDatabase(): Promise<void> {
  const collections = await mongoose.connection.db?.collections();
  if (!collections) return;
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/** Drops the throwaway database and closes the connection. */
export async function disconnectTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  try {
    await mongoose.connection.db?.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
