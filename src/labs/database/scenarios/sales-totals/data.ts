import { literal } from '../../../../platform/sql';

export interface Order {
  id: number;
  country: string;
  total: number;
}

export interface OrderItem {
  orderId: number;
  product: string;
  quantity: number;
}

export interface DataSet {
  orders: Order[];
  items: OrderItem[];
}

export const START_SQL = `SELECT o.country,
       COUNT(*) AS orders,
       SUM(i.quantity) AS items,
       SUM(o.total) AS revenue
FROM orders o
JOIN order_items i ON i.order_id = o.id
GROUP BY o.country
ORDER BY o.country;`;

export const SCHEMA_SQL = `CREATE TABLE orders (
  id      INTEGER PRIMARY KEY,
  country TEXT NOT NULL,
  -- Euros for the whole order, including delivery.
  -- SQLite has no exact type for money. Most other
  -- databases have one, such as DECIMAL(10, 2).
  total   REAL NOT NULL
);

-- One row for each product in an order.
-- Every order has at least one row here.
CREATE TABLE order_items (
  id       INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id),
  product  TEXT NOT NULL,
  quantity INTEGER NOT NULL
);`;

/**
 * The data that the learner sees on the map. In Sweden, every order has one item row, so the
 * first query is right there. Both Swedish orders have the same total, which SUM(DISTINCT) merges.
 */
export const VISIBLE_DATA: DataSet = {
  orders: [
    { id: 3101, country: 'Ireland', total: 84 },
    { id: 3102, country: 'Portugal', total: 212 },
    { id: 3103, country: 'Sweden', total: 45 },
    { id: 3104, country: 'Ireland', total: 129.5 },
    { id: 3105, country: 'Portugal', total: 60 },
    { id: 3106, country: 'Sweden', total: 45 },
    { id: 3107, country: 'Ireland', total: 18.9 },
    { id: 3108, country: 'Portugal', total: 39 },
  ],
  items: [
    { orderId: 3101, product: 'Headlamp', quantity: 1 },
    { orderId: 3102, product: 'Tent', quantity: 1 },
    { orderId: 3102, product: 'Sleeping mat', quantity: 2 },
    { orderId: 3102, product: 'Camping mug', quantity: 4 },
    { orderId: 3103, product: 'Gas stove', quantity: 1 },
    { orderId: 3104, product: 'Backpack', quantity: 1 },
    { orderId: 3104, product: 'Rain cover', quantity: 1 },
    { orderId: 3105, product: 'Water bottle', quantity: 2 },
    { orderId: 3105, product: 'Lunch box', quantity: 1 },
    { orderId: 3106, product: 'Hammock', quantity: 1 },
    { orderId: 3107, product: 'Trail map', quantity: 2 },
    { orderId: 3108, product: 'Dry bag', quantity: 3 },
  ],
};

/**
 * Same tables with other rows. It catches solutions that only fit the visible data: fixed
 * countries or factors, and DISTINCT on items (order 4101 has two equal rows).
 */
export const SECOND_DATA: DataSet = {
  orders: [
    { id: 4101, country: 'Austria', total: 75 },
    { id: 4102, country: 'Austria', total: 75 },
    { id: 4103, country: 'Estonia', total: 0 },
    { id: 4104, country: 'Estonia', total: 19.9 },
    { id: 4105, country: 'Malta', total: 310.35 },
    { id: 4106, country: 'Austria', total: 12.1 },
    { id: 4107, country: 'Malta', total: 19.9 },
  ],
  items: [
    { orderId: 4101, product: 'Tarp', quantity: 1 },
    { orderId: 4101, product: 'Tarp', quantity: 1 },
    { orderId: 4102, product: 'Tarp', quantity: 1 },
    { orderId: 4102, product: 'Rope', quantity: 6 },
    { orderId: 4103, product: 'Sticker', quantity: 2 },
    { orderId: 4103, product: 'Catalogue', quantity: 1 },
    { orderId: 4104, product: 'Spoon', quantity: 2 },
    { orderId: 4104, product: 'Fork', quantity: 2 },
    { orderId: 4104, product: 'Knife', quantity: 1 },
    { orderId: 4104, product: 'Plate', quantity: 1 },
    { orderId: 4105, product: 'Family tent', quantity: 1 },
    { orderId: 4106, product: 'Whistle', quantity: 3 },
    { orderId: 4107, product: 'Compass', quantity: 1 },
  ],
};

export function setupScript({ orders, items }: DataSet): string {
  return [
    'PRAGMA foreign_keys = ON;',
    SCHEMA_SQL,
    ...orders.map(({ id, country, total }) => `INSERT INTO orders VALUES (${id}, ${literal(country)}, ${total});`),
    ...items.map(({ orderId, product, quantity }, i) => `INSERT INTO order_items VALUES (${i + 1}, ${orderId}, ${literal(product)}, ${quantity});`),
  ].join('\n');
}

export const withoutOrder = ({ orders, items }: DataSet, id: number): DataSet => ({
  orders: orders.filter((order) => order.id !== id),
  items: items.filter((item) => item.orderId !== id),
});
