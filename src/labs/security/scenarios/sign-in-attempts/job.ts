import type { ServerJob } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import HMAC_JS from '../../hmac.js?raw';
import { createRequests, hashPassword, SCHEMA_SQL, type DataSet } from './data';
import PASSWORDS_JS from './passwords.js?raw';

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'login.js': solution, 'passwords.js': PASSWORDS_JS, 'hmac.js': HMAC_JS },
  entry: 'login.js',
  database: `${SCHEMA_SQL}\n${insertRows('users', data.users.map(({ id, name, email, password }) => ({ id, name, email, password_hash: hashPassword(password, `s${id}`) })))}`,
  requests: createRequests(data),
  inspect: { users: 'SELECT id, failed_attempts, locked_until FROM users ORDER BY id' },
});
