import { Router } from 'express';
import { login, logout, me, refresh, register } from '../controllers/auth.controller';
import { authRateLimiter } from '../middleware/rateLimit';
import { requireAllowedOrigin } from '../middleware/requireAllowedOrigin';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import { loginSchema, registerSchema } from '../validators/auth.validators';

/**
 * Authentication routes mounted at `/api/auth`.
 *
 * - register/login are rate limited and validated before touching the DB.
 * - refresh/logout read the HttpOnly refresh cookie (never an Authorization header).
 * - The access token is returned in the JSON body and sent as `Bearer` by clients.
 */
export const authRouter = Router();

authRouter.use(requireDatabase);

authRouter.post('/register', authRateLimiter, validate({ body: registerSchema }), register);
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), login);
authRouter.post('/refresh', requireAllowedOrigin, refresh);
authRouter.post('/logout', requireAllowedOrigin, logout);
authRouter.get('/me', requireAuth, me);
