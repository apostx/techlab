import type { ServerJob } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';

/** All amounts are in cents. */
export interface Account {
  id: number;
  owner: string;
  balance: number;
  /** The highest balance that a youth account can have. */
  maximum: number | null;
}

export interface Transfer {
  sender: number;
  receiver: number;
  amount: number;
  /** The server loses its power after the first change in the database. */
  powerCut?: boolean;
}

export interface DataSet {
  accounts: Account[];
  transfers: Transfer[];
}

export const VISIBLE_DATA: DataSet = {
  accounts: [
    { id: 1, owner: 'Nora', balance: 80000, maximum: null },
    { id: 2, owner: 'Femi', balance: 30000, maximum: null },
    { id: 3, owner: 'Lia', balance: 48000, maximum: 50000 },
  ],
  transfers: [
    { sender: 1, receiver: 2, amount: 10000 },
    { sender: 1, receiver: 3, amount: 5000 },
    { sender: 2, receiver: 1, amount: 90000 },
    { sender: 1, receiver: 9, amount: 7000 },
    { sender: 1, receiver: 2, amount: 2500, powerCut: true },
    { sender: 2, receiver: 3, amount: 2000 },
  ],
};

/** Other accounts, a negative amount, two power cuts and valid transfers after each kind of failure. */
export const SECOND_DATA: DataSet = {
  accounts: [
    { id: 11, owner: 'Tomas', balance: 1000, maximum: 20000 },
    { id: 12, owner: 'Aiko', balance: 64000, maximum: null },
    { id: 13, owner: 'Ravi', balance: 19900, maximum: 20000 },
    { id: 14, owner: 'Elin', balance: 500, maximum: null },
  ],
  transfers: [
    { sender: 12, receiver: 13, amount: 101 },
    { sender: 12, receiver: 13, amount: 100 },
    { sender: 14, receiver: 12, amount: -300 },
    { sender: 11, receiver: 14, amount: 1000, powerCut: true },
    { sender: 11, receiver: 14, amount: 1000 },
    { sender: 11, receiver: 12, amount: 1 },
    { sender: 77, receiver: 12, amount: 400 },
    { sender: 12, receiver: 11, amount: 19000, powerCut: true },
    { sender: 14, receiver: 11, amount: 1500 },
  ],
};

export const SCHEMA_SQL = `PRAGMA foreign_keys = ON;

-- All amounts are in cents.
CREATE TABLE accounts (
  id      INTEGER PRIMARY KEY,
  owner   TEXT NOT NULL,
  balance INTEGER NOT NULL
          CHECK (balance >= 0),
  -- Only youth accounts have a maximum.
  maximum INTEGER
          CHECK (balance <= maximum)
);

-- The history that the customers see.
CREATE TABLE transfers (
  id       INTEGER PRIMARY KEY,
  sender   INTEGER NOT NULL
           REFERENCES accounts (id),
  receiver INTEGER NOT NULL
           REFERENCES accounts (id),
  amount   INTEGER NOT NULL
           CHECK (amount > 0)
);`;

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';

const take = db.prepare(\`
  UPDATE accounts SET balance = balance - ?
  WHERE id = ?\`);
const give = db.prepare(\`
  UPDATE accounts SET balance = balance + ?
  WHERE id = ?\`);
const note = db.prepare(\`
  INSERT INTO transfers (sender, receiver, amount)
  VALUES (?, ?, ?)\`);

app.post('/transfers', (req, res) => {
  const { sender, receiver, amount } = req.body;

  take.run(amount, sender);
  give.run(amount, receiver);
  note.run(sender, receiver, amount);

  res.sendStatus(201);
});
`;

export const serverJob = (solution: string, { accounts, transfers }: DataSet): ServerJob => ({
  files: { 'transfers.js': solution },
  entry: 'transfers.js',
  database: `${SCHEMA_SQL}\n${insertRows('accounts', accounts.map((row) => ({ ...row })))}`,
  inspect: {
    accounts: 'SELECT id, owner, balance, maximum FROM accounts ORDER BY id',
    transfers: 'SELECT sender, receiver, amount FROM transfers ORDER BY id',
  },
  requests: transfers.map(({ powerCut, ...body }) => ({ method: 'POST', path: '/transfers', cookies: {}, body, powerCut })),
});
