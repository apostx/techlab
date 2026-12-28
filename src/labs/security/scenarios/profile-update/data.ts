import type { ServerJob, ServerRequest } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import { authSource } from '../../auth';

export interface User {
  id: number;
  name: string;
  phone: string;
  city: string;
  role: string;
  /** In cents. */
  credit: number;
  company_id: number;
}

/** What people may change on their own. */
export const OWN_FIELDS = ['name', 'phone', 'city'] as const;

export interface Update {
  userId: number;
  body: Record<string, string | number>;
}

export interface DataSet {
  users: User[];
  /** Session key of each user. */
  sessions: Record<string, number>;
  updates: Update[];
}

export const VISIBLE_DATA: DataSet = {
  users: [
    { id: 1, name: 'Mara Stein', phone: '0151 200', city: 'Graz', role: 'admin', credit: 0, company_id: 1 },
    { id: 2, name: 'Nils Berg', phone: '0151 300', city: 'Linz', role: 'member', credit: 1500, company_id: 1 },
    { id: 3, name: 'Odile Roux', phone: '0151 400', city: 'Lyon', role: 'admin', credit: 9000, company_id: 2 },
    { id: 4, name: 'Paul Ito', phone: '0151 500', city: 'Bern', role: 'member', credit: 0, company_id: 2 },
    { id: 5, name: 'Rosa Lang', phone: '0151 600', city: 'Bonn', role: 'member', credit: 700, company_id: 1 },
  ],
  sessions: { 'k7f2': 1, 'p3x9': 2, 'w5d1': 3, 'c8r4': 4, 'm2q6': 5 },
  updates: [
    { userId: 1, body: { phone: '0151 288' } },
    { userId: 2, body: { name: 'Nils Berger', city: 'Wels' } },
    { userId: 3, body: { phone: '' } },
    { userId: 2, body: { city: 'Enns', role: 'admin' } },
    { userId: 4, body: { credit: 99900 } },
    { userId: 2, body: { company_id: 2 } },
    { userId: 4, body: { ROLE: 'admin' } },
    { userId: 5, body: { "role = 'admin', city": 'Köln' } },
    { userId: 2, body: { nickname: 'Nilo' } },
  ],
};

/** Other users, other forbidden fields and other names that contain SQL. */
export const SECOND_DATA: DataSet = {
  users: [
    { id: 11, name: 'Pia Holm', phone: '555 10', city: 'Oslo', role: 'member', credit: 0, company_id: 7 },
    { id: 12, name: 'Quinn Adler', phone: '555 20', city: 'Bergen', role: 'admin', credit: 250, company_id: 8 },
  ],
  sessions: { 'h2': 11, 'j4': 12 },
  updates: [
    { userId: 11, body: { name: 'Pia Holm-Lie', phone: '555 11', city: 'Moss' } },
    { userId: 11, body: { id: 12 } },
    { userId: 11, body: { Credit: 5000, phone: '555 12' } },
    { userId: 11, body: { 'city = city, credit': 5000 } },
    { userId: 11, body: { "phone = '', company_id": 8 } },
    { userId: 11, body: { '"role"': 'admin' } },
    { userId: 12, body: { city: '' } },
    { userId: 12, body: { id: 40 } },
  ],
};

export const START_JS = `import { app } from './app.js';
import { requireUser } from './auth.js';
import { db } from './db.js';

// Saves the profile form with the fields name, phone
// and city. The app sends only the fields that changed.
app.patch('/profile', requireUser, (req, res) => {
  const fields = Object.keys(req.body);
  if (fields.length === 0) return res.sendStatus(400);

  const changes = fields.map((field) => \`\${field} = ?\`);
  const values = fields.map((field) => req.body[field]);

  db.prepare(\`
    UPDATE users SET \${changes.join(', ')} WHERE id = ?
  \`).run(...values, req.user.id);

  res.sendStatus(204);
});
`;

export const SCHEMA_SQL = `CREATE TABLE users (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  city       TEXT NOT NULL,
  -- member or admin
  role       TEXT NOT NULL,
  -- In cents. Pays for meeting rooms.
  credit     INTEGER NOT NULL,
  -- People see the bookings of their company.
  company_id INTEGER NOT NULL
);`;

export const AUTH_JS = authSource(VISIBLE_DATA.sessions);

export const createRequests = ({ updates, sessions }: DataSet): ServerRequest[] =>
  updates.map(({ userId, body }) => ({ method: 'PATCH', path: '/profile', cookies: { session: Object.keys(sessions).find((key) => sessions[key] === userId)! }, body }));

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'profile.js': solution, 'auth.js': authSource(data.sessions) },
  entry: 'profile.js',
  database: `${SCHEMA_SQL}\n${insertRows('users', data.users.map((row) => ({ ...row })))}`,
  requests: createRequests(data),
  inspect: { users: 'SELECT id, name, phone, city, role, credit, company_id FROM users ORDER BY rowid' },
});
