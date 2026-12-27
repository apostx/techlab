import { insertRows } from '../../../../platform/sql';
import type { SqlJob } from '../../engine/run';

/** One message of a payment provider. A provider can send the same payment again. */
export interface Message {
  provider: string;
  /** The number that the provider gives to a payment. Payments in cash have none. */
  reference: string | null;
  order: number;
  amount: number;
}

export interface DataSet {
  /** Messages that the shop saved before the script. */
  before: Message[];
  /** Messages that arrive after the script. */
  after: Message[];
}

const message = (provider: string, reference: string | null, order: number, amount: number): Message => ({ provider, reference, order, amount });

/** Three things look like duplicates but are not: two parts of cash, two equal parts, and the same number at two providers. */
export const VISIBLE_DATA: DataSet = {
  before: [
    message('card', 'P-501', 71, 60),
    message('card', 'P-502', 72, 25),
    message('card', 'P-502', 72, 25),
    message('cash', null, 73, 10),
    message('cash', null, 73, 10),
    message('wallet', 'P-501', 74, 45),
    message('card', 'P-503', 71, 60),
  ],
  after: [
    message('card', 'P-503', 71, 60),
    message('wallet', 'P-502', 75, 32.5),
    message('card', 'P-504', 76, 25),
    message('card', 'P-504', 76, 25),
    message('cash', null, 76, 25),
  ],
};

export const SECOND_DATA: DataSet = {
  before: [
    message('bank', 'T-9', 301, 120),
    message('card', 'T-9', 302, 80),
    message('bank', 'T-9', 301, 120),
    message('card', 'T-10', 302, 80),
    message('cash', null, 303, 15),
    message('cash', null, 304, 15),
    message('bank', 'T-9', 301, 120),
    message('cash', null, 303, 15),
    message('bank', 'T-11', 301, 120),
  ],
  after: [
    message('cash', null, 306, 15),
    message('cash', null, 306, 15),
    message('bank', 'T-11', 301, 120),
    message('card', 'T-11', 305, 9.5),
    message('card', 'T-9', 302, 80),
    message('bank', 'T-12', 301, 120),
  ],
};

export const SCHEMA_SQL = `CREATE TABLE payments (
  id           INTEGER PRIMARY KEY,
  -- card, wallet or cash
  provider     TEXT NOT NULL,
  -- The number of the payment at this provider.
  -- NULL if the customer paid in cash.
  provider_ref TEXT,
  order_id     INTEGER NOT NULL,
  amount       REAL NOT NULL
);`;

export const MESSAGES_JS = `import { app } from './app.js';
import { db } from './db.js';

// A provider sends a message for each payment. If it gets
// no answer in time, it sends the same message again.
app.post('/payment-messages', (req, res) => {
  const { provider, reference, order, amount } = req.body;

  try {
    db.prepare(\`
      INSERT INTO payments
        (provider, provider_ref, order_id, amount)
      VALUES (?, ?, ?, ?)
    \`).run(provider, reference, order, amount);
  } catch (error) {
    // The payment is already saved. This is no problem.
    if (!error.message.includes('UNIQUE')) throw error;
  }

  res.sendStatus(200);
});
`;

export const START_SQL = `-- This script runs once. After it, the shop
-- continues to receive messages.
SELECT provider_ref, COUNT(*) AS number_of_rows
FROM payments
GROUP BY provider_ref
HAVING COUNT(*) > 1;
`;

const toRow = ({ provider, reference, order, amount }: Message) => ({ provider, provider_ref: reference, order_id: order, amount });

export const createJob = (script: string, { before, after }: DataSet): SqlJob => ({
  setup: `${SCHEMA_SQL}\n${insertRows('payments', before.map(toRow))}`,
  script,
  after: [...after.map((entry) => insertRows('payments', [toRow(entry)])), 'SELECT id, provider, provider_ref, order_id, amount FROM payments ORDER BY id'],
});
