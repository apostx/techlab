import type { ServerJob, ServerRequest } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';

interface Customer {
  id: number;
  name: string;
}

interface Order {
  id: number;
  customerId: number;
  day: string;
  items: { product: string; quantity: number }[];
}

export interface DataSet {
  customers: Customer[];
  orders: Order[];
  /** The days that the staff opens, one after the other. */
  days: string[];
}

/** An order on the page, as the server has to send it. */
export interface OrderView {
  id: number;
  customer: string;
  items: { product: string; quantity: number }[];
}

const PRODUCTS = ['Tulips', 'Roses', 'Card', 'Vase', 'Lilies', 'Ribbon'];

/** Orders with one to three items each. The last order of a day with several orders is a gift card without items. */
const createOrders = (firstId: number, day: string, customerIds: number[]): Order[] =>
  customerIds.map((customerId, i) => {
    const id = firstId + i;
    const count = i > 0 && i === customerIds.length - 1 ? 0 : (id % 3) + 1;
    return { id, customerId, day, items: Array.from({ length: count }, (_, n) => ({ product: PRODUCTS[(id + n * 2) % PRODUCTS.length]!, quantity: ((id + n) % 2) + 1 })) };
  });

export const VISIBLE_DATA: DataSet = {
  customers: ['Ada Moss', 'Bo Lind', 'Cleo Park', 'Dan Ortiz', 'Eva Kern', 'Finn Shaw'].map((name, i) => ({ id: i + 1, name })),
  orders: [
    ...createOrders(301, '2026-05-07', [2, 5]),
    ...createOrders(303, '2026-05-08', [1, 4, 1, 6, 3]),
    ...createOrders(308, '2026-05-10', [3, 2, 6, 1, 5, 4, 2, 3, 1, 6, 4, 5]),
  ],
  days: ['2026-05-07', '2026-05-08', '2026-05-09', '2026-05-10'],
};

/** Other customers, a day with 40 orders and orders that are not sorted by day. */
export const SECOND_DATA: DataSet = {
  customers: Array.from({ length: 15 }, (_, i) => ({ id: 40 + i, name: `Customer ${String.fromCharCode(65 + i)}` })),
  orders: [
    ...createOrders(900, '2026-02-14', Array.from({ length: 40 }, (_, i) => 40 + ((i * 7) % 15))),
    ...createOrders(860, '2026-02-15', [44, 44, 51]),
  ],
  days: ['2026-02-14', '2026-02-15', '2026-02-16'],
};

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';

// The page for the staff: all orders of one day.
app.get('/orders', (req, res) => {
  const orders = db.prepare(\`
    SELECT id, customer_id
    FROM orders
    WHERE day = ?
    ORDER BY id
  \`).all(req.query.day);

  res.json(orders.map((order) => {
    const { name } = db.prepare(\`
      SELECT name FROM customers WHERE id = ?
    \`).get(order.customer_id);

    const items = db.prepare(\`
      SELECT product, quantity
      FROM items
      WHERE order_id = ?
      ORDER BY id
    \`).all(order.id);

    return { id: order.id, customer: name, items };
  }));
});
`;

export const SCHEMA_SQL = `CREATE TABLE customers (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE orders (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL
              REFERENCES customers (id),
  day         TEXT NOT NULL
);

-- A gift card is an order without items.
CREATE TABLE items (
  id       INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL
           REFERENCES orders (id),
  product  TEXT NOT NULL,
  quantity INTEGER NOT NULL
);`;

export const ordersOf = ({ customers, orders }: DataSet, day: string): OrderView[] =>
  orders.filter((order) => order.day === day).sort((a, b) => a.id - b.id).map(({ id, customerId, items }) => ({ id, customer: customers.find((customer) => customer.id === customerId)!.name, items }));

export const createRequests = ({ days }: DataSet): ServerRequest[] => days.map((day) => ({ method: 'GET', path: `/orders?day=${day}`, cookies: {} }));

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'orders.js': solution },
  entry: 'orders.js',
  database: [
    SCHEMA_SQL,
    insertRows('customers', data.customers.map((row) => ({ ...row }))),
    insertRows('orders', data.orders.map(({ id, customerId, day }) => ({ id, customer_id: customerId, day }))),
    insertRows('items', data.orders.flatMap(({ id, items }) => items.map((item) => ({ order_id: id, ...item })))),
  ].join('\n'),
  requests: createRequests(data),
});
