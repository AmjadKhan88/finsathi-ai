import type { AuthContext } from '../middleware/requireAuth';

// Makes `req.auth` (set by the requireAuth middleware) visible to TypeScript
// across every route, controller, and test without casts.
declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}
