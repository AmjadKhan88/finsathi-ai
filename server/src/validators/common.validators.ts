import { z } from 'zod';
import { isIsoDate } from '../utils/dates';

/** Calendar date in `YYYY-MM-DD` format that must be a real date (no 2026-02-30). */
export const isoDateSchema = z
  .string()
  .refine((value) => isIsoDate(value), 'Date must be a valid calendar date in YYYY-MM-DD format.');
