import type { ServerJob, ServerRequest } from '../../../../platform/server/run';
import { BOOKINGS_JS, configSource, createHeader, type DataSet } from './data';
import HMAC_JS from '../../hmac.js?raw';
import JWT_JS from './jwt.js?raw';

export { JWT_JS };

/** One request for each token. The tokens get their times from the clock, because the server reads it as well. */
export const createRequests = (data: DataSet, now = Date.now() / 1000): ServerRequest[] =>
  data.cases.map((test) => {
    const header = createHeader(test, data, now);
    const headers: Record<string, string> = header === undefined ? {} : { Authorization: header };
    return { method: 'GET', path: '/bookings', cookies: {}, headers };
  });

export const serverJob = (solution: string, data: DataSet, requests: ServerRequest[]): ServerJob => ({
  files: {
    'auth.js': solution,
    'bookings.js': BOOKINGS_JS,
    'config.js': configSource(data),
    'jwt.js': JWT_JS,
    'hmac.js': HMAC_JS,
    'data.js': `export const bookings = ${JSON.stringify(data.bookings)};`,
  },
  entry: 'bookings.js',
  solution: 'auth.js',
  requests,
});
