import type { ServerJob, ServerOutcome, ServerRequest } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';

export interface Order {
  id: number;
  /** Without seconds, so several orders can have the same time. */
  time: string;
  customer: string;
}

/** What happens while somebody scrolls through the list. */
export type Event = 'load' | { arrives: Order } | { cancelled: number };

export interface DataSet {
  orders: Order[];
  events: Event[];
}

export const PAGE_SIZE = 4;

const order = (id: number, time: string, customer: string): Order => ({ id, time: `2026-03-02 ${time}`, customer });

export const VISIBLE_DATA: DataSet = {
  orders: [
    order(101, '09:05', 'Ruiz'),
    order(102, '09:12', 'Boateng'),
    order(103, '09:30', 'Lang'),
    // Taken on the phone and typed in later.
    order(104, '09:20', 'Yilmaz'),
    order(105, '09:41', 'Novak'),
    order(106, '09:41', 'Evans'),
    order(107, '09:41', 'Costa'),
    order(108, '09:41', 'Haas'),
    order(109, '09:55', 'Ito'),
    order(110, '10:02', 'Berg'),
    order(111, '10:10', 'Adler'),
  ],
  events: ['load', { arrives: order(112, '10:15', 'Moreau') }, 'load', { cancelled: 110 }, { cancelled: 109 }, 'load'],
};

/** Many orders with the same time, several changes between two pages, and a list that ends with a full page. */
export const SECOND_DATA: DataSet = {
  orders: [
    order(51, '11:00', 'A'), order(52, '11:00', 'B'), order(53, '11:00', 'C'), order(54, '11:00', 'D'), order(55, '11:00', 'E'), order(56, '11:00', 'F'),
    order(57, '10:30', 'G'), order(58, '11:20', 'H'), order(59, '11:20', 'I'), order(60, '10:45', 'J'), order(61, '11:25', 'K'), order(62, '10:30', 'L'),
    order(63, '10:30', 'M'), order(64, '11:31', 'N'),
  ],
  events: ['load', { arrives: order(65, '11:40', 'O') }, { arrives: order(66, '11:41', 'P') }, 'load', { cancelled: 61 }, { cancelled: 59 }, { cancelled: 58 }, 'load', { arrives: order(67, '11:50', 'Q') }, 'load', 'load'],
};

/** The sequence that the app promises: the newest order first. */
export const sortOrders = (orders: Order[]) => [...orders].sort((a, b) => b.time.localeCompare(a.time) || b.id - a.id);

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';

const PAGE_SIZE = 4;

// The list of open orders. When somebody scrolls to its
// end, the app asks for the next page. It also sends the
// time and id of the last order that it shows, as
// lastTime and lastId. For page 1, it has none.
app.get('/orders', (req, res) => {
  const page = Number(req.query.page);

  const orders = db.prepare(\`
    SELECT id, time, customer
    FROM orders
    WHERE status = 'open'
    ORDER BY time DESC
    LIMIT ? OFFSET ?
  \`).all(PAGE_SIZE, (page - 1) * PAGE_SIZE);

  res.json(orders);
});
`;

export const CHANGES_JS = `import { app } from './app.js';
import { db } from './db.js';

// These routes work. The shop and the office use them.
app.post('/orders', (req, res) => {
  const { id, time, customer } = req.body;
  db.prepare(\`
    INSERT INTO orders (id, time, customer, status)
    VALUES (?, ?, ?, 'open')
  \`).run(id, time, customer);
  res.sendStatus(201);
});

app.post('/orders/:id/cancel', (req, res) => {
  db.prepare(\`
    UPDATE orders SET status = 'cancelled' WHERE id = ?
  \`).run(req.params.id);
  res.sendStatus(204);
});
`;

export const SCHEMA_SQL = `CREATE TABLE orders (
  id       INTEGER PRIMARY KEY,
  -- Such as 2026-03-02 09:41
  time     TEXT NOT NULL,
  customer TEXT NOT NULL,
  -- open, packed or cancelled
  status   TEXT NOT NULL
);`;

const serverJob = (solution: string, { orders }: DataSet, requests: ServerRequest[]): ServerJob => ({
  files: { 'server.js': "import './orders.js';\nimport './changes.js';", 'orders.js': solution, 'changes.js': CHANGES_JS },
  entry: 'server.js',
  solution: 'orders.js',
  database: `${SCHEMA_SQL}\n${insertRows('orders', orders.map((row) => ({ ...row, status: 'open' })))}`,
  requests,
  inspect: { orders: "SELECT id, time, customer FROM orders WHERE status = 'open'" },
});

export interface Scrolling {
  requests: ServerRequest[];
  outcome: ServerOutcome;
}

/** The orders in an answer. Anything else counts as an empty page. */
export function readOrders(body: string | null): Order[] {
  try {
    const orders: unknown = JSON.parse(body ?? '');
    return Array.isArray(orders) ? orders.filter((candidate) => typeof candidate?.id === 'number' && typeof candidate.time === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Scrolls through the list like the app. Each request for a page depends on the answer before it.
 * So the page runs the server again from the start with one more page each time. The results are always the same.
 */
export async function scroll(run: (jobs: ServerJob[]) => Promise<ServerOutcome[]>, solution: string, data: DataSet): Promise<Scrolling> {
  const requests: ServerRequest[] = [];
  let outcome: ServerOutcome = { ok: true, answers: [] };
  let page = 0;
  let last: Order | undefined;
  for (const event of data.events) {
    if (event === 'load') {
      page++;
      const position = last ? `&lastTime=${encodeURIComponent(last.time)}&lastId=${last.id}` : '';
      requests.push({ method: 'GET', path: `/orders?page=${page}${position}`, cookies: {} });
      [outcome] = (await run([serverJob(solution, data, requests)])) as [ServerOutcome];
      if (!outcome.ok) return { requests, outcome };
      last = readOrders(outcome.answers.at(-1)!.body).at(-1) ?? last;
    } else if ('arrives' in event) {
      requests.push({ method: 'POST', path: '/orders', cookies: {}, body: event.arrives });
    } else {
      requests.push({ method: 'POST', path: `/orders/${event.cancelled}/cancel`, cookies: {} });
    }
  }
  return { requests, outcome };
}
