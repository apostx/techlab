const HEAD = `import { app } from './app.js';
import { db } from './db.js';

app.get('/orders', (req, res) => {`;

/** Used by the unit tests and the browser tests. */
export const FIXED = `${HEAD}
  const orders = db.prepare(\`
    SELECT orders.id, customers.name AS customer
    FROM orders
    JOIN customers ON customers.id = orders.customer_id
    WHERE orders.day = ?
    ORDER BY orders.id
  \`).all(req.query.day);

  const items = db.prepare(\`
    SELECT items.order_id, items.product, items.quantity
    FROM items
    JOIN orders ON orders.id = items.order_id
    WHERE orders.day = ?
    ORDER BY items.id
  \`).all(req.query.day);

  res.json(orders.map((order) => ({
    ...order,
    items: items
      .filter((item) => item.order_id === order.id)
      .map(({ product, quantity }) => ({ product, quantity })),
  })));
});
`;

/** One query for everything. With a JOIN, orders without items disappear. A LEFT JOIN would keep them. */
const oneQuery = (join: string) => `${HEAD}
  const rows = db.prepare(\`
    SELECT orders.id, customers.name AS customer,
           items.product, items.quantity
    FROM orders
    JOIN customers ON customers.id = orders.customer_id
    ${join} items ON items.order_id = orders.id
    WHERE orders.day = ?
    ORDER BY orders.id, items.id
  \`).all(req.query.day);

  const orders = new Map();
  for (const { id, customer, product, quantity } of rows) {
    if (!orders.has(id)) orders.set(id, { id, customer, items: [] });
    if (product) orders.get(id).items.push({ product, quantity });
  }
  res.json([...orders.values()]);
});
`;

export const LOSES_ORDERS = oneQuery('JOIN');
export const ONE_LEFT_JOIN = oneQuery('LEFT JOIN');
