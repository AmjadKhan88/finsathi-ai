import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { env } from '../config/env';
import { logger } from '../config/logger';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Attaches a request ID (honoring a safe incoming `X-Request-Id`), echoes it
 * back on the response, and logs one structured line per completed request.
 * Headers, cookies, and bodies are never logged.
 */
export const requestLogger = pinoHttp({
  logger,
  quietReqLogger: true,
  genReqId(req, res) {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    return requestId;
  },
  autoLogging: {
    ignore(req) {
      if (env.NODE_ENV === 'test') return true;
      const url = req.url ?? '';
      return url === '/api/health' || url.startsWith('/api/health?');
    },
  },
  // Log only what is needed for debugging; headers (cookies, authorization)
  // and bodies are never written to logs.
  serializers: {
    req(req) {
      return { id: req.id, method: req.method, url: req.url };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
