import type { ServerRequest } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import type { ConcurrentCase, ConcurrentJob, Schedule } from '../../engine/concurrent';

export interface Order {
  product: number;
  customer: string;
  quantity: number;
}

/** Two orders that arrive at the same time, one at each server. */
export interface Run {
  /** When the statements of the second server run. */
  timing: string;
  schedule: Schedule | 'all';
  /** Pieces in stock before the orders, by product id. */
  stock: Record<number, number>;
  orders: [Order, Order];
}

const BOWL = 1;
const ALL_OF_SECOND = 99;

const run = (timing: string, schedule: Schedule | 'all', stock: number, first: number, second: number): Run => ({
  timing,
  schedule,
  stock: { [BOWL]: stock },
  orders: [
    { product: BOWL, customer: 'Ana', quantity: first },
    { product: BOWL, customer: 'Ben', quantity: second },
  ],
});

const IN_TURNS = Array(40).fill(1) as Schedule;

export const VISIBLE_RUNS: Run[] = [
  run('one after the other', [], 5, 2, 1),
  run('Ben after statement 1', [1, ALL_OF_SECOND], 5, 2, 1),
  run('Ben after statement 1', [1, ALL_OF_SECOND], 1, 1, 1),
  run('in turns', IN_TURNS, 5, 2, 1),
  run('in turns', IN_TURNS, 1, 1, 1),
];

/** Other numbers and every point of interruption. In the last run, the orders have nothing to do with each other. */
export const SECOND_RUNS: Run[] = [
  run('all', 'all', 4, 3, 2),
  run('all', 'all', 10, 4, 6),
  run('all', 'all', 2, 3, 2),
  {
    timing: 'all',
    schedule: 'all',
    stock: { 7: 2, 8: 3 },
    orders: [
      { product: 7, customer: 'Ana', quantity: 2 },
      { product: 8, customer: 'Ben', quantity: 1 },
    ],
  },
];

export const SCHEMA_SQL = `CREATE TABLE products (
  id    INTEGER PRIMARY KEY,
  -- Pieces on the shelf that are not sold.
  stock INTEGER NOT NULL
);

CREATE TABLE orders (
  id         INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL
             REFERENCES products (id),
  customer   TEXT NOT NULL,
  quantity   INTEGER NOT NULL
);`;

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';

app.post('/orders', async (req, res) => {
  const { product, customer, quantity } = req.body;

  const { stock } = await db.get(
    'SELECT stock FROM products WHERE id = ?', product);
  if (stock < quantity) {
    return res.status(409).json({ error: 'Sold out' });
  }

  await db.run(
    'UPDATE products SET stock = ? WHERE id = ?',
    stock - quantity, product);

  await db.run(\`
    INSERT INTO orders (product_id, customer, quantity)
    VALUES (?, ?, ?)\`,
    product, customer, quantity);

  res.sendStatus(201);
});
`;

export const toRequests = ({ orders }: Run) => orders.map((order) => ({ method: 'POST', path: '/orders', cookies: {}, body: order })) as [ServerRequest, ServerRequest];

const toCase = (entry: Run): ConcurrentCase => ({
  database: `${SCHEMA_SQL}\n${insertRows('products', Object.entries(entry.stock).map(([id, stock]) => ({ id: Number(id), stock })))}`,
  requests: toRequests(entry),
  schedule: entry.schedule,
});

export const createJob = (solution: string, runs: Run[]): ConcurrentJob => ({
  files: { 'orders.js': solution },
  entry: 'orders.js',
  inspect: {
    products: 'SELECT id, stock FROM products ORDER BY id',
    orders: 'SELECT product_id, customer, quantity FROM orders ORDER BY id',
  },
  cases: runs.map(toCase),
});
