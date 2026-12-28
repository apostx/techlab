import type { ServerRequest } from '../../../../platform/server/run';
import { hmacSha256 } from '../../hmac';

export interface Attempt {
  /** Minutes after midnight. */
  minute: number;
  email: string;
  password: string;
  /** Address of the computer. Each guess of the attacker comes from another one. */
  ip: string;
}

export interface DataSet {
  users: { id: number; name: string; email: string; password: string }[];
  attempts: Attempt[];
}

export const MAX_ATTEMPTS = 3;
export const LOCK_MINUTES = 15;

const at = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const attempts = (rows: [time: string, email: string, password: string, ip?: string][]): Attempt[] =>
  rows.map(([time, email, password, ip = '192.0.2.10'], i) => ({ minute: at(time), email, password, ip: ip === '*' ? `203.0.113.${20 + i * 7}` : ip }));

const [MARA, NILS] = ['mara@mail.example', 'nils@mail.example'];

export const VISIBLE_DATA: DataSet = {
  users: [
    { id: 1, name: 'Mara', email: MARA, password: 'violet-harbour-41' },
    { id: 2, name: 'Nils', email: NILS, password: 'sunshine7' },
  ],
  attempts: attempts([
    ['09:01', MARA, 'violet-harbour-14'],
    ['09:02', MARA, 'violet-harbour-41'],
    ['09:10', NILS, '123456', '*'],
    ['09:10', NILS, 'password1', '*'],
    ['09:10', NILS, 'qwertz', '*'],
    ['09:11', NILS, 'sunshine7', '*'],
    ['09:12', MARA, 'violet-harbour', '192.0.2.10'],
    ['09:13', MARA, 'Violet-harbour-41'],
    ['09:14', MARA, 'violet-harbour-41'],
    ['09:15', 'otto@mail.example', 'sunshine7', '*'],
    ['09:28', NILS, 'sunshine7', '198.51.100.4'],
  ]),
};

const [PIA, QUINN] = ['pia@post.example', 'quinn@post.example'];

/** An account that is closed twice, two accounts under attack at once, and a typing mistake right after the end of the lock. */
export const SECOND_DATA: DataSet = {
  users: [
    { id: 11, name: 'Pia', email: PIA, password: 'fjord' },
    { id: 12, name: 'Quinn', email: QUINN, password: 'letmein' },
  ],
  attempts: attempts([
    ['10:00', PIA, 'a', '*'],
    ['10:00', QUINN, 'a', '*'],
    ['10:00', PIA, 'b', '*'],
    ['10:01', QUINN, 'b', '*'],
    ['10:01', PIA, 'c', '*'],
    ['10:02', QUINN, 'letmein'],
    ['10:03', PIA, 'fjord', '*'],
    ['10:20', PIA, 'Fjord'],
    ['10:21', PIA, 'fjord'],
    ['10:30', PIA, 'd', '*'],
    ['10:30', PIA, 'e', '*'],
    ['10:30', PIA, 'f', '*'],
    ['10:43', PIA, 'fjord', '*'],
    ['10:47', PIA, 'fjord'],
  ]),
};

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';
import { verifyPassword } from './passwords.js';

const MAX_ATTEMPTS = 3;
const LOCK_TIME = 15 * 60 * 1000; // 15 minutes

app.post('/login', (req, res) => {
  const { email, password } = req.body;

  const user = db.prepare(\`
    SELECT * FROM users WHERE email = ?
  \`).get(email);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({
      error: 'The email or the password is wrong',
    });
  }

  res.json({ name: user.name });
});
`;

export const PASSWORDS_HELP = `// Compares a password with the stored hash.
// Returns true or false.
verifyPassword(password, hash);
`;

export const SCHEMA_SQL = `CREATE TABLE users (
  id              INTEGER PRIMARY KEY,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,

  -- These columns are new. No code uses them yet.
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  -- A time like Date.now(), or NULL.
  locked_until    INTEGER
);`;

const MIDNIGHT = Date.UTC(2026, 10, 3);
export const toTime = (minute: number) => MIDNIGHT + minute * 60_000;
export const toMinute = (time: number) => Math.round((time - MIDNIGHT) / 60_000);

export const hashPassword = (password: string, salt: string) => `${salt}.${hmacSha256(salt, password)}`;

export const createRequests = (data: DataSet): ServerRequest[] =>
  data.attempts.map(({ minute, email, password, ip }) => ({ method: 'POST', path: '/login', cookies: {}, body: { email, password }, ip, time: toTime(minute) }));
