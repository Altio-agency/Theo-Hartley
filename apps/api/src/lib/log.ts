import { pino } from 'pino';
import { env } from '../env.js';

/** One logger for the whole API. Cookies, auth headers and request bodies are never logged (bodies hold passwords and tokens). */
export const log = pino({
  level: env.isTest ? (process.env.DEBUG_ERRORS ? 'error' : 'silent') : env.isProd ? 'info' : 'warn',
  redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]', 'res.headers["set-cookie"]'], censor: '[hidden]' },
});
