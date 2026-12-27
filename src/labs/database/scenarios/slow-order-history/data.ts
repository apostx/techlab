export interface DataSet {
  orders: number;
  customers: number;
  /** The customer with the most orders, and how many of ten orders are from this customer. */
  largest: number;
  share: number;
  requests: ApiRequest[];
}

export interface ApiRequest {
  label: string;
  /** Part of the API: the first page of the history, a later page, or one order. */
  kind: 'first' | 'next' | 'single';
  sql: string;
}

const PAGE = 20;

const firstPage = (customer: number): ApiRequest => ({
  label: `history, customer ${customer}`,
  kind: 'first',
  sql: `SELECT id, placed_at, total
FROM orders
WHERE customer_id = ${customer}
ORDER BY placed_at DESC
LIMIT ${PAGE}`,
});

const nextPage = (customer: number, before: string): ApiRequest => ({
  label: `next page, customer ${customer}`,
  kind: 'next',
  sql: `SELECT id, placed_at, total
FROM orders
WHERE customer_id = ${customer}
  AND placed_at < '${before}'
ORDER BY placed_at DESC
LIMIT ${PAGE}`,
});

const singleOrder = (id: number): ApiRequest => ({
  label: `order ${id}`,
  kind: 'single',
  sql: `SELECT id, placed_at, status, total
FROM orders
WHERE id = ${id}`,
});

export const VISIBLE_DATA: DataSet = {
  orders: 20000,
  customers: 400,
  largest: 7,
  share: 3,
  requests: [firstPage(42), firstPage(7), nextPage(7, '2025-06-01 00:00:00'), singleOrder(1207)],
};

/** Other customers and sizes. Customer 900 has no orders. */
export const SECOND_DATA: DataSet = {
  orders: 12000,
  customers: 90,
  largest: 3,
  share: 7,
  requests: [firstPage(3), firstPage(88), firstPage(900), nextPage(3, '2024-05-01 12:00:00'), nextPage(88, '2025-01-01 00:00:00'), singleOrder(77)],
};

export const SCHEMA_SQL = `CREATE TABLE orders (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  -- For example 2025-06-30 14:05:00
  placed_at   TEXT NOT NULL,
  status      TEXT NOT NULL,
  total       REAL NOT NULL
);`;

/** Creates the rows with SQL. The numbers look random, but they are the same in every run. */
export const setupScript = ({ orders, customers, largest, share }: DataSet) => `${SCHEMA_SQL}
WITH RECURSIVE numbers (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ${orders})
INSERT INTO orders
SELECT n,
       CASE WHEN n % 10 < ${share} THEN ${largest} ELSE 1 + n * 7919 % ${customers} END,
       datetime('2024-01-01', '+' || (n * 104729 % 1000003) || ' minutes'),
       CASE WHEN n % 40 = 0 THEN 'open' ELSE 'sent' END,
       n * 37 % 30000 / 100.0
FROM numbers;`;

export const START_SQL = `-- The indexes of the table orders.
-- SQLite can find an order by its id without one.
`;

export const API_JS = `import { app } from './app.js';
import { db } from './db.js';

// The app shows 20 orders and loads more when the user scrolls.
// It then sends the time of the last order that it has.
app.get('/customers/:id/orders', (req, res) => {
  const { before } = req.query;

  res.json(before
    ? db.prepare(\`
        SELECT id, placed_at, total
        FROM orders
        WHERE customer_id = ?
          AND placed_at < ?
        ORDER BY placed_at DESC
        LIMIT 20\`).all(req.params.id, before)
    : db.prepare(\`
        SELECT id, placed_at, total
        FROM orders
        WHERE customer_id = ?
        ORDER BY placed_at DESC
        LIMIT 20\`).all(req.params.id));
});
`;
