import type { ServerJob, ServerRequest } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import { authSource } from '../../auth';

export interface Account {
  id: number;
  name: string;
  address: string;
  /** 1 if all parcels are held back. */
  on_hold: number;
}

export interface Visit {
  /** The site whose page sends the request. "null" for a page that hides where it comes from. */
  origin: string;
  action: 'parcels' | 'address' | 'hold';
  /** The new address, or 1 and 0 to hold the parcels back or not. */
  value?: string;
}

export interface DataSet {
  /** The address of the app itself. */
  appOrigin: string;
  accounts: Account[];
  sessions: Record<string, number>;
  /** All requests come from the browser of the first account. */
  visits: Visit[];
}

export const VISIBLE_DATA: DataSet = {
  appOrigin: 'https://parcelfox.example',
  accounts: [
    { id: 1, name: 'Mara Stein', address: '4 Mill Lane', on_hold: 0 },
    { id: 2, name: 'Nils Berg', address: '9 Dock Road', on_hold: 0 },
  ],
  sessions: { 'k7f2': 1, 'p3x9': 2 },
  visits: [
    { origin: 'https://parcelfox.example', action: 'parcels' },
    { origin: 'https://parcelfox.example', action: 'address', value: '7 Mill Lane' },
    { origin: 'https://parcelfox.example', action: 'hold', value: '1' },
    { origin: 'https://shoes.example', action: 'parcels' },
    { origin: 'https://win-a-phone.example', action: 'address', value: '1 Thief Street' },
    { origin: 'https://win-a-phone.example', action: 'hold', value: '0' },
    { origin: 'https://parcelfox.example.prizes.example', action: 'address', value: '2 Thief Street' },
    { origin: 'https://forum.parcelfox.example', action: 'address', value: '3 Thief Street' },
    { origin: 'null', action: 'address', value: '4 Thief Street' },
  ],
};

/** Another address of the app, and foreign sites whose names contain or end with it. */
export const SECOND_DATA: DataSet = {
  appOrigin: 'https://my.quickpost.example',
  accounts: [{ id: 5, name: 'Pia Holm', address: '1 Fjord Street', on_hold: 0 }],
  sessions: { 'h2': 5 },
  visits: [
    { origin: 'https://my.quickpost.example', action: 'address', value: '2 Fjord Street' },
    { origin: 'https://quickpost.example', action: 'address', value: '5 Thief Street' },
    { origin: 'https://not-my.quickpost.example', action: 'hold', value: '1' },
    { origin: 'http://my.quickpost.example', action: 'address', value: '6 Thief Street' },
    { origin: 'https://my.quickpost.example:8443', action: 'address', value: '7 Thief Street' },
    { origin: 'https://evil-my.quickpost.example', action: 'address', value: '8 Thief Street' },
    { origin: 'https://my.quickpost.example', action: 'hold', value: '1' },
    { origin: 'null', action: 'hold', value: '0' },
    { origin: 'https://books.example', action: 'parcels' },
  ],
};

export const START_JS = `import { app } from './app.js';
import { requireUser } from './auth.js';
import { APP_ORIGIN } from './config.js';
import { db } from './db.js';

app.use(requireUser);

// Partner shops show this list inside their own pages.
app.get('/parcels', (req, res) => {
  res.json(db.prepare(\`
    SELECT shop, status
    FROM parcels
    WHERE account_id = ?
  \`).all(req.user.id));
});

// Two forms in the app send these requests.
app.post('/address', (req, res) => {
  db.prepare(\`
    UPDATE accounts SET address = ? WHERE id = ?
  \`).run(req.body.address, req.user.id);
  res.sendStatus(204);
});

app.post('/hold', (req, res) => {
  db.prepare(\`
    UPDATE accounts SET on_hold = ? WHERE id = ?
  \`).run(req.body.on, req.user.id);
  res.sendStatus(204);
});
`;

export const AUTH_NOTE = `// The browser gets the session cookie with SameSite=None.
// So it also sends the cookie when another site shows our
// parcel list in a frame.`;

export const AUTH_JS = authSource(VISIBLE_DATA.sessions, AUTH_NOTE);

export const configSource = ({ appOrigin }: DataSet) => `// The address of our app, as browsers write it.
export const APP_ORIGIN = '${appOrigin}';
`;

export const SCHEMA_SQL = `CREATE TABLE accounts (
  id      INTEGER PRIMARY KEY,
  name    TEXT NOT NULL,
  address TEXT NOT NULL,
  -- 1 while the parcels stay in the depot.
  on_hold INTEGER NOT NULL
);

CREATE TABLE parcels (
  id         INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL
             REFERENCES accounts (id),
  shop       TEXT NOT NULL,
  status     TEXT NOT NULL
);`;

/** How a browser describes the way from one site to another. Sites with the same last two parts and the same protocol count as one. */
function siteRelation(from: string, to: string) {
  if (from === to) return 'same-origin';
  const site = (origin: string) => `${origin.split('://')[0]} ${origin.replace(/^.*:\/\//, '').replace(/:\d+$/, '').split('.').slice(-2).join('.')}`;
  return from !== 'null' && site(from) === site(to) ? 'same-site' : 'cross-site';
}

/** The requests of the browser, with the headers that it adds on its own. */
export const createRequests = ({ appOrigin, visits, sessions }: DataSet): ServerRequest[] =>
  visits.map(({ origin, action, value }) => ({
    method: action === 'parcels' ? 'GET' : 'POST',
    path: `/${action}`,
    cookies: { session: Object.keys(sessions)[0]! },
    headers: {
      // Browsers do not send this header when a page or a frame only loads something.
      ...(action !== 'parcels' && { Origin: origin }),
      'Sec-Fetch-Site': siteRelation(origin, appOrigin),
      ...(action !== 'parcels' && { 'Content-Type': 'application/x-www-form-urlencoded' }),
    },
    ...(action !== 'parcels' && { body: { [action === 'address' ? 'address' : 'on']: value } }),
  }));

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'account.js': solution, 'auth.js': authSource(data.sessions, AUTH_NOTE), 'config.js': configSource(data) },
  entry: 'account.js',
  database: [
    SCHEMA_SQL,
    insertRows('accounts', data.accounts.map((row) => ({ ...row }))),
    insertRows('parcels', data.accounts.map(({ id }) => ({ account_id: id, shop: id % 2 === 1 ? 'Shoes & Co' : 'Book Barn', status: 'on its way' }))),
  ].join('\n'),
  requests: createRequests(data),
  inspect: { accounts: 'SELECT id, name, address, on_hold FROM accounts ORDER BY id' },
});
