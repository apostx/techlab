import type { ServerJob, ServerRequest } from '../../../../platform/server/run';

export interface Customer {
  id: number;
  name: string;
}

export interface User {
  id: number;
  name: string;
  /** Users of a customer have the role customer. All others work for Orrin Rentals. */
  role: string;
  customerId: number | null;
}

export interface Invoice {
  id: number;
  customerId: number;
  orderedBy: number;
  item: string;
  total: number;
}

export interface DataSet {
  customers: Customer[];
  users: User[];
  sessions: { id: string; userId: number }[];
  invoices: Invoice[];
}

export interface InvoiceRequest {
  /** Null for a request without a session. */
  userId: number | null;
  invoiceId: number;
}

export const VISIBLE_DATA: DataSet = {
  customers: [
    { id: 21, name: 'Northlight' },
    { id: 22, name: 'Birch & Sons' },
    { id: 23, name: 'Oakline' },
  ],
  users: [
    { id: 1, name: 'Ada Lind', role: 'customer', customerId: 21 },
    { id: 2, name: 'Ben Moss', role: 'customer', customerId: 21 },
    { id: 3, name: 'Cleo Hart', role: 'customer', customerId: 22 },
    { id: 4, name: 'Dara Quinn', role: 'finance', customerId: null },
    { id: 5, name: 'Emil Roth', role: 'warehouse', customerId: null },
  ],
  sessions: [
    { id: 'demo-7f3a', userId: 1 },
    { id: 'demo-c41e', userId: 2 },
    { id: 'demo-92d8', userId: 3 },
    { id: 'demo-e0b5', userId: 4 },
    { id: 'demo-3b6c', userId: 5 },
  ],
  invoices: [
    { id: 5012, customerId: 21, orderedBy: 1, item: 'Stage lights, 3 days', total: 1284.5 },
    { id: 5013, customerId: 22, orderedBy: 3, item: 'Marquee 10 × 15 m', total: 2960 },
    { id: 5014, customerId: 23, orderedBy: 6, item: 'Sound system, 1 day', total: 745.25 },
  ],
};

/** The requests on the map. The key of a row is its position, starting with 1. */
export const VISIBLE_REQUESTS: InvoiceRequest[] = [
  { userId: 1, invoiceId: 5012 },
  { userId: 1, invoiceId: 5013 },
  { userId: 2, invoiceId: 5012 },
  { userId: 3, invoiceId: 5013 },
  { userId: 4, invoiceId: 5013 },
  { userId: 5, invoiceId: 5012 },
  { userId: null, invoiceId: 5012 },
  { userId: 1, invoiceId: 5999 },
];

/**
 * Other companies, users and invoices, against solutions that contain fixed values.
 * Some ids of users and customers are equal, so mixing up the two columns gives wrong answers.
 */
export const SECOND_DATA: DataSet = {
  customers: [
    { id: 1, name: 'Harbor Press' },
    { id: 2, name: 'Juniper Events' },
  ],
  users: [
    { id: 1, name: 'Noor Falk', role: 'customer', customerId: 2 },
    { id: 2, name: 'Otis Vale', role: 'customer', customerId: 1 },
    { id: 3, name: 'Petra Lund', role: 'customer', customerId: 1 },
    { id: 4, name: 'Quim Sala', role: 'finance', customerId: null },
    { id: 5, name: 'Rhea Stone', role: 'sales', customerId: null },
  ],
  sessions: [
    { id: 'demo-18aa', userId: 1 },
    { id: 'demo-5d02', userId: 2 },
    { id: 'demo-b7c9', userId: 3 },
    { id: 'demo-f364', userId: 4 },
    { id: 'demo-60e1', userId: 5 },
  ],
  invoices: [
    { id: 801, customerId: 1, orderedBy: 2, item: 'Folding chairs, 120 pieces', total: 318.4 },
    { id: 802, customerId: 2, orderedBy: 1, item: 'Projector and screen', total: 429.9 },
    { id: 803, customerId: 1, orderedBy: 3, item: 'Dance floor 6 × 6 m', total: 1175.6 },
  ],
};

/** Every user, and a visitor without a session, asks for every invoice and for one that does not exist. */
export const SECOND_REQUESTS: InvoiceRequest[] = [...SECOND_DATA.users.map((user) => user.id), null].flatMap((userId) =>
  [...SECOND_DATA.invoices.map((invoice) => invoice.id), 899].map((invoiceId) => ({ userId, invoiceId })),
);

/** The rule from the situation: users of the company that owns the invoice, and finance staff. */
export const mayOpen = (user: User | null, invoice: Invoice) =>
  user !== null && (user.role === 'finance' || user.customerId === invoice.customerId);

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';
import { requireSignIn } from './session.js';

app.get('/invoices/:id', requireSignIn, (req, res) => {
  const id = Number(req.params.id);
  const invoice = db.invoices.findOne({ id });

  if (!invoice) {
    return res.status(404).json({ error: 'Invoice not found' });
  }

  res.json(invoice);
});
`;

export const SESSION_JS = `import { db } from './db.js';

// Finds the user who sent the request.
// The browser sends the session id in a cookie.
export function requireSignIn(req, res, next) {
  const session = db.sessions.findOne({ id: req.cookies.session });

  if (!session) {
    return res.status(401).json({ error: 'Please sign in' });
  }

  req.user = db.users.findOne({ id: session.userId });
  next();
}
`;

function tableSource(name: string, rows: object[]): string {
  const value = (cell: unknown) => (typeof cell === 'string' ? `'${cell}'` : String(cell));
  const lines = rows.map((row) => `  { ${Object.entries(row).map(([column, cell]) => `${column}: ${value(cell)}`).join(', ')} },`);
  return `export const ${name} = [\n${lines.join('\n')}\n];\n`;
}

export const dataSource = (data: DataSet) => `// The tables of the portal. Read them with db from db.js:
// db.invoices.findOne({ id: 5012 }) returns the first row
//   with these values, or null.
// db.invoices.findMany({ customerId: 21 }) returns an array
//   of all rows with these values.
// You can use several columns at once. There is no need for await.

${Object.entries(data).map(([name, rows]) => tableSource(name, rows)).join('\n')}`;

export const sessionCookies = (data: DataSet, userId: number | null): Record<string, string> => {
  const session = data.sessions.find((candidate) => candidate.userId === userId);
  return session ? { session: session.id } : {};
};

export const invoicePath = (invoiceId: number) => `/invoices/${invoiceId}`;

export function serverJob(solution: string, data: DataSet, requests: InvoiceRequest[]): ServerJob {
  return {
    files: { 'invoices.js': solution, 'session.js': SESSION_JS, 'data.js': dataSource(data) },
    entry: 'invoices.js',
    requests: requests.map(({ userId, invoiceId }): ServerRequest => ({ method: 'GET', path: invoicePath(invoiceId), cookies: sessionCookies(data, userId) })),
  };
}
