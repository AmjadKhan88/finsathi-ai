import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createApp } from '../src/app';
import { connectToDatabase } from '../src/config/db';

const app = createApp();
let databaseConnection: Promise<void> | undefined;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  databaseConnection ??= connectToDatabase();
  await databaseConnection;
  app(req, res);
}
