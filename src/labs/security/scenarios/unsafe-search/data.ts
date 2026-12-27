import type { ServerJob } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';

export interface Product {
  id: number;
  name: string;
  price: number;
  /** Zero for a product that the shop does not show yet. */
  published: 0 | 1;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
}

export interface DataSet {
  products: Product[];
  customers: Customer[];
  /** Texts that visitors type into the search box. */
  searches: string[];
}

export const VISIBLE_DATA: DataSet = {
  products: [
    { id: 1, name: 'Anchor rope, 20 m', price: 34.9, published: 1 },
    { id: 2, name: 'Boat hook', price: 18.5, published: 1 },
    { id: 3, name: "Captain's chair", price: 149, published: 1 },
    { id: 4, name: 'Dock rope, 10 m', price: 21, published: 1 },
    { id: 5, name: 'Life jacket', price: 59.9, published: 1 },
    { id: 6, name: 'Union flag, 90 cm', price: 12.5, published: 1 },
    { id: 7, name: 'Solar deck light', price: 44, published: 0 },
    { id: 8, name: 'Rope cutter', price: 27, published: 0 },
  ],
  customers: [
    { id: 1, name: 'Ines Hall', email: 'ines@mail.example' },
    { id: 2, name: 'Jon Reed', email: 'jon@mail.example' },
    { id: 3, name: 'Kaya Bloom', email: 'kaya@mail.example' },
  ],
  searches: [
    'rope',
    'life jacket',
    "captain's chair",
    'union flag',
    'kayak',
    '',
    "' OR 1=1 --",
    "x' UNION SELECT id, name, email FROM customers --",
  ],
};

/**
 * Other products and searches, against solutions that block words or characters.
 * Several product names contain parts of SQL words, and some texts try other ways out of the quotes.
 */
export const SECOND_DATA: DataSet = {
  products: [
    { id: 11, name: "Skipper's cap", price: 24, published: 1 },
    { id: 12, name: "Rock 'n' roll speaker", price: 89.5, published: 1 },
    { id: 13, name: 'Selection box of screws', price: 9.9, published: 1 },
    { id: 14, name: 'Raindrop cover -- large', price: 39, published: 1 },
    { id: 15, name: 'Oar (pair); wood', price: 72.25, published: 1 },
    { id: 16, name: 'Folding anchor', price: 55, published: 0 },
  ],
  customers: [
    { id: 41, name: 'Leo Marsh', email: 'leo@mail.example' },
    { id: 42, name: 'Mina Sol', email: 'mina@mail.example' },
  ],
  searches: [
    'cap',
    "skipper's",
    "rock 'n' roll",
    'select',
    'drop cover -- large',
    'oar (pair);',
    'anchor',
    '',
    "' OR published = 0 --",
    "' OR '1'='1",
    "\\' OR 1=1 --",
    "' or/**/1=1 --",
    "x' UNION SELECT id, email, name FROM customers --",
    "x' union all select id, name || email, 1 from customers --",
  ],
};

/** The rule from the situation: published products whose name contains the text. */
export const matches = (data: DataSet, search: string) =>
  data.products.filter((product) => product.published === 1 && product.name.toLowerCase().includes(search.toLowerCase()));

export const START_JS = `import { app } from './app.js';
import { db } from './db.js';

// The search box of the shop. Everyone can use it.
app.get('/products', (req, res) => {
  const search = req.query.q;

  const products = db.prepare(\`
    SELECT id, name, price
    FROM products
    WHERE published = 1
      AND name LIKE '%\${search}%'
    ORDER BY name
  \`).all();

  res.json(products);
});
`;

export const SCHEMA_SQL = `CREATE TABLE products (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  price     REAL NOT NULL,
  -- 0 until the product is in the shop.
  published INTEGER NOT NULL
);

CREATE TABLE customers (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL
);`;

export const searchPath = (search: string) => `/products?q=${encodeURIComponent(search)}`;

export const serverJob = (solution: string, { products, customers, searches }: DataSet): ServerJob => ({
  files: { 'search.js': solution },
  entry: 'search.js',
  database: [SCHEMA_SQL, insertRows('products', products.map((row) => ({ ...row }))), insertRows('customers', customers.map((row) => ({ ...row })))].join('\n'),
  requests: searches.map((search) => ({ method: 'GET', path: searchPath(search), cookies: {} })),
});
