import type { ServerRequest } from '../../../../platform/server/run';

/** Prices are in cents. */
export interface Product {
  id: number;
  name: string;
  price: number;
}

export interface Action {
  /** Minutes after ten o'clock. */
  minute: number;
  /** Opens the page of this product. Without it, the action opens the list. */
  product?: number;
  newPrice?: number;
}

export interface DataSet {
  products: Product[];
  actions: Action[];
}

/** Entries stay in the cache for this many minutes. */
export const CACHE_MINUTES = 10;

export const VISIBLE_DATA: DataSet = {
  products: [
    { id: 1, name: 'Earl Grey', price: 1200 },
    { id: 2, name: 'Sencha', price: 1850 },
    { id: 3, name: 'Rooibos', price: 990 },
  ],
  actions: [
    { minute: 0 },
    { minute: 1, product: 1 },
    { minute: 1, product: 2 },
    { minute: 2, product: 1 },
    { minute: 3, product: 1, newPrice: 1450 },
    { minute: 4, product: 1 },
    { minute: 4 },
    { minute: 5, product: 2 },
    { minute: 6 },
    { minute: 20, product: 1 },
  ],
};

/** Several changes of one product, an unknown product, and ids that start with the same digit. */
export const SECOND_DATA: DataSet = {
  products: [
    { id: 4, name: 'Assam', price: 700 },
    { id: 41, name: 'Chai', price: 810 },
    { id: 42, name: 'Mint', price: 640 },
  ],
  actions: [
    { minute: 0, product: 41 },
    { minute: 0, product: 4 },
    { minute: 1, product: 4, newPrice: 750 },
    { minute: 1 },
    { minute: 2, product: 4 },
    { minute: 2, product: 41 },
    { minute: 3, product: 4, newPrice: 720 },
    { minute: 3, product: 99, newPrice: 100 },
    { minute: 4, product: 4 },
    { minute: 4 },
    { minute: 5, product: 41 },
    { minute: 6, product: 41, newPrice: 800 },
    { minute: 6, product: 4 },
    { minute: 7 },
    { minute: 7, product: 41 },
    { minute: 8, product: 99 },
    { minute: 18, product: 4 },
    { minute: 18 },
  ],
};

export const START_JS = `import { app } from './app.js';
import { cache } from './cache.js';
import { db } from './db.js';

const TEN_MINUTES = 600;

app.get('/products', async (req, res) => {
  const cached = await cache.get('products');
  if (cached) return res.json(cached);

  const products = db.prepare(\`
    SELECT id, name, price FROM products ORDER BY id
  \`).all();
  await cache.set('products', products, TEN_MINUTES);
  res.json(products);
});

app.get('/products/:id', async (req, res) => {
  const key = \`product:\${req.params.id}\`;
  const cached = await cache.get(key);
  if (cached) return res.json(cached);

  const product = db.prepare(\`
    SELECT id, name, price FROM products WHERE id = ?
  \`).get(req.params.id);
  if (!product) return res.sendStatus(404);
  await cache.set(key, product, TEN_MINUTES);
  res.json(product);
});

// The office changes a price.
app.put('/products/:id/price', async (req, res) => {
  const { changes } = db
    .prepare('UPDATE products SET price = ? WHERE id = ?')
    .run(req.body.price, req.params.id);
  if (changes === 0) return res.sendStatus(404);
  res.sendStatus(204);
});
`;

export const CACHE_HELP = `// The cache runs next to the database, like Redis.
// All functions return a promise.

// The stored value, or null.
await cache.get(key);

// Stores a value. After this time, it is gone.
await cache.set(key, value, seconds);

// Removes one or more entries.
await cache.delete(key, otherKey);
`;

export const SCHEMA_SQL = `CREATE TABLE products (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  -- In cents.
  price INTEGER NOT NULL
);`;

const TEN_O_CLOCK = Date.UTC(2026, 9, 5, 10);

export const createRequests = ({ actions }: DataSet): ServerRequest[] =>
  actions.map(({ minute, product, newPrice }) => ({
    method: newPrice === undefined ? 'GET' : 'PUT',
    path: `/products${product === undefined ? '' : `/${product}`}${newPrice === undefined ? '' : '/price'}`,
    cookies: {},
    ...(newPrice !== undefined && { body: { price: newPrice } }),
    time: TEN_O_CLOCK + minute * 60_000,
  }));
