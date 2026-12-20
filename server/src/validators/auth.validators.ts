import { z } from 'zod';

/** Trims, lowercases, then validates an email address. */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(254, 'Email must be at most 254 characters.'));

/** Matches the client-side password rules: 8-128 chars, at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter your full name (at least 2 characters).')
      .max(80, 'Name must be at most 80 characters.'),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    // Never apply the full password policy on login: only a length guard to
    // protect bcrypt from abusive payloads. Wrong credentials always get 401.
    password: z
      .string()
      .min(1, 'Enter your password.')
      .max(128, 'Password must be 128 characters or fewer.'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
