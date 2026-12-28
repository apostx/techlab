import { hmacSha256, toBase64Url } from '../../hmac';

export interface User {
  id: string;
  name: string;
}

export interface Claims {
  sub: string;
  aud: string;
  iat: number;
  exp: number;
}

/** One request with its token, described in the way a tester would do it. */
export interface TokenCase {
  label: string;
  /** Whether the server may accept the token, and if not, why. */
  kind: 'valid' | 'forged' | 'expired' | 'audience' | 'unusable';
  /** The user in the token. */
  sub?: string;
  aud?: string;
  /** Tokens are valid for eight hours. */
  hoursOld?: number;
  /** What was done with the token after the sign-in service issued it. */
  change?: { claims?: Partial<Claims>; key?: string } | 'none' | 'cut';
  /** The header is sent as it is, without a token. */
  text?: string;
}

export interface DataSet {
  users: User[];
  bookings: { id: number; userId: string; ferry: string }[];
  key: string;
  service: string;
  cases: TokenCase[];
}

export const VISIBLE_DATA: DataSet = {
  users: [
    { id: 'u7', name: 'Mara' },
    { id: 'u8', name: 'Nils' },
  ],
  bookings: [
    { id: 311, userId: 'u7', ferry: 'Oban – Mull, 14 June' },
    { id: 312, userId: 'u8', ferry: 'Mallaig – Skye, 2 July' },
    { id: 313, userId: 'u8', ferry: 'Skye – Mallaig, 9 July' },
  ],
  key: 'demo-key-not-a-real-secret-41',
  service: 'bookings',
  cases: [
    { label: 'Mara, signed in today', kind: 'valid', sub: 'u7', hoursOld: 1 },
    { label: 'Nils, signed in today', kind: 'valid', sub: 'u8', hoursOld: 3 },
    { label: 'Nils, signed in last week', kind: 'expired', sub: 'u8', hoursOld: 170 },
    { label: 'Mara’s token, changed to u8', kind: 'forged', sub: 'u7', hoursOld: 1, change: { claims: { sub: 'u8' } } },
    { label: 'New token, no signature', kind: 'forged', sub: 'u8', hoursOld: 0, change: 'none' },
    { label: 'New token, other key', kind: 'forged', sub: 'u8', hoursOld: 0, change: { key: 'my-own-key' } },
    { label: 'Mara’s newsletter token', kind: 'audience', sub: 'u7', aud: 'newsletter', hoursOld: 1 },
    { label: 'A text, but no token', kind: 'unusable', text: 'Bearer hello' },
    { label: 'No token', kind: 'unusable' },
  ],
};

/** Other users, key and service, against solutions with fixed values. */
export const SECOND_DATA: DataSet = {
  users: [
    { id: 'u31', name: 'Olga' },
    { id: 'u32', name: 'Piet' },
  ],
  bookings: [
    { id: 41, userId: 'u31', ferry: 'Rostock – Gedser, 1 May' },
    { id: 42, userId: 'u32', ferry: 'Puttgarden – Rødby, 3 May' },
  ],
  key: 'demo-key-of-the-test-system',
  service: 'tickets',
  cases: [
    { label: 'Olga, signed in just now', kind: 'valid', sub: 'u31', hoursOld: 0 },
    { label: 'Piet, signed in seven hours ago', kind: 'valid', sub: 'u32', hoursOld: 7 },
    { label: 'Piet, signed in nine hours ago', kind: 'expired', sub: 'u32', hoursOld: 9 },
    { label: 'an old token of Piet with a later end', kind: 'forged', sub: 'u32', hoursOld: 9, change: { claims: { exp: 4102444800 } } },
    { label: 'a newsletter token that was changed to this service', kind: 'forged', sub: 'u31', aud: 'newsletter', hoursOld: 1, change: { claims: { aud: 'tickets' } } },
    { label: 'a token with a cut signature', kind: 'forged', sub: 'u31', hoursOld: 1, change: 'cut' },
    { label: 'a token with the key of the other system', kind: 'forged', sub: 'u31', hoursOld: 1, change: { key: VISIBLE_DATA.key } },
    { label: 'a token without a signature', kind: 'forged', sub: 'u31', hoursOld: 0, change: 'none' },
    { label: 'a token for the service bookings', kind: 'audience', sub: 'u31', aud: 'bookings', hoursOld: 1 },
    { label: 'two dots', kind: 'unusable', text: 'Bearer ..' },
    { label: 'an empty header', kind: 'unusable', text: '' },
  ],
};

const HOUR = 3600;

/** Creates the token of a case. The time is in seconds. */
export function createHeader(test: TokenCase, { key, service }: DataSet, now: number): string | undefined {
  if (!test.sub) return test.text;
  const iat = Math.floor(now) - (test.hoursOld ?? 0) * HOUR;
  const claims: Claims = { sub: test.sub, aud: test.aud ?? service, iat, exp: iat + 8 * HOUR };
  const change = typeof test.change === 'object' ? test.change : {};

  const encode = (header: object, payload: object) => `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
  if (test.change === 'none') return `Bearer ${encode({ alg: 'none', typ: 'JWT' }, claims)}.`;

  const header = { alg: 'HS256', typ: 'JWT' };
  const issued = encode(header, claims);
  const signature = hmacSha256(change.key ?? key, issued);
  // The signature stays the one of the original payload.
  const sent = change.claims ? encode(header, { ...claims, ...change.claims }) : issued;
  return `Bearer ${sent}.${test.change === 'cut' ? signature.slice(0, -4) : signature}`;
}

export const START_JS = `import jwt from './jwt.js';

// Finds the user who sent the request.
// The app sends the token in the header Authorization.
export function requireToken(req, res, next) {
  const [, token] = (req.get('Authorization') ?? '').split(' ');
  const claims = jwt.decode(token);

  if (!claims) {
    return res.status(401).json({ error: 'Please sign in' });
  }

  req.userId = claims.sub;
  next();
}
`;

export const BOOKINGS_JS = `import { app } from './app.js';
import { requireToken } from './auth.js';
import { db } from './db.js';

app.get('/bookings', requireToken, (req, res) => {
  res.json(db.bookings.findMany({ userId: req.userId }));
});
`;

export const configSource = ({ key, service }: DataSet) => `// The sign-in service signs each token with this key.
// Only the servers of the company know it.
export const TOKEN_KEY = '${key}';

// The name of this service. The sign-in service writes it
// into the claim aud of every token for this service.
export const SERVICE = '${service}';
`;
