import { insertRows } from '../../../../platform/sql';
import type { SqlJob } from '../../engine/run';

/** Prices are in cents. */
export interface Product {
  id: number;
  name: string;
  price: number;
  stock: number;
}

export interface LogEntry {
  product_id: number;
  price: number;
  /** Date and time, such as 2026-04-14 09:30. */
  changed_at: string;
}

export interface DataSet {
  /** The table now, after the wrong statement. */
  products: Product[];
  backup: Product[];
  log: LogEntry[];
  /** The price that the wrong statement gave to all products. */
  wrongPrice: number;
}

const product = (id: number, name: string, price: number, stock: number): Product => ({ id, name, price, stock });
const entry = (product_id: number, price: number, changed_at: string): LogEntry => ({ product_id, price, changed_at });

export const VISIBLE_DATA: DataSet = {
  wrongPrice: 4900,
  backup: [
    product(1, 'City bike', 64900, 5),
    product(2, 'Helmet', 5900, 12),
    product(3, 'Bell', 1250, 40),
    product(4, 'Lock', 3900, 9),
    product(5, 'Pump', 2400, 7),
    product(6, 'Child seat', 8900, 4),
    product(7, 'Saddle', 4900, 6),
  ],
  log: [
    entry(3, 1250, '2026-04-13 16:30'),
    entry(2, 5500, '2026-04-14 09:30'),
    entry(4, 4200, '2026-04-14 10:10'),
    entry(8, 4500, '2026-04-14 10:30'),
    entry(4, 4400, '2026-04-14 11:45'),
    entry(6, 8500, '2026-04-14 14:20'),
    entry(9, 1900, '2026-04-14 14:40'),
  ],
  products: [
    product(1, 'City bike', 4900, 4),
    product(2, 'Helmet', 4900, 10),
    product(3, 'Bell', 4900, 37),
    product(4, 'Folding lock', 4900, 9),
    product(6, 'Child seat', 8500, 3),
    product(7, 'Saddle', 4900, 6),
    product(8, 'Rain cape', 4900, 20),
    product(9, 'Gloves', 1900, 15),
  ],
};

/** A lower price that came back later, two deleted products and a log that is not sorted by time. */
export const SECOND_DATA: DataSet = {
  wrongPrice: 1000,
  backup: [product(21, 'Tent', 21900, 3), product(22, 'Stove', 6500, 8), product(23, 'Lamp', 1000, 30), product(24, 'Mat', 3400, 11), product(25, 'Mug', 900, 50), product(26, 'Rope', 1700, 14)],
  log: [
    entry(24, 2900, '2026-06-02 12:00'),
    entry(24, 3100, '2026-06-02 08:15'),
    entry(22, 5900, '2026-06-02 09:00'),
    entry(22, 6500, '2026-06-02 13:30'),
    entry(27, 7700, '2026-06-02 10:00'),
    entry(27, 7200, '2026-06-02 15:10'),
    entry(28, 450, '2026-06-02 11:20'),
  ],
  products: [product(21, 'Tent', 1000, 2), product(22, 'Camping stove', 1000, 8), product(23, 'Lamp', 1000, 21), product(24, 'Mat', 1000, 0), product(27, 'Backpack', 7200, 5), product(28, 'Spoon', 1000, 80)],
};

export const SCHEMA_SQL = `-- The shop works with this table.
CREATE TABLE products (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  -- In cents.
  price INTEGER NOT NULL,
  -- Goes down with each sale.
  stock INTEGER NOT NULL
);

-- A copy of products from 02:00 last night.
CREATE TABLE backup_products (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL
);

-- The app writes a row for each price change
-- and for the price of each new product.
CREATE TABLE price_log (
  product_id INTEGER NOT NULL,
  price      INTEGER NOT NULL,
  -- Such as 2026-04-14 09:30
  changed_at TEXT NOT NULL
);`;

export const START_SQL = `DELETE FROM products;

INSERT INTO products (id, name, price, stock)
SELECT id, name, price, stock
FROM backup_products;
`;

export const createJob = (script: string, { products, backup, log }: DataSet): SqlJob => ({
  setup: [SCHEMA_SQL, insertRows('products', products.map((row) => ({ ...row }))), insertRows('backup_products', backup.map((row) => ({ ...row }))), insertRows('price_log', log.map((row) => ({ ...row })))].join('\n'),
  script,
  after: ['SELECT id, name, price, stock FROM products ORDER BY id'],
});
