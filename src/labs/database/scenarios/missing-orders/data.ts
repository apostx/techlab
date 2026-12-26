export interface Customer {
  id: number;
  name: string;
  email: string;
}

export interface Order {
  id: number;
  customerId: number | null;
  placedOn: string;
  total: number;
}

export interface DataSet {
  customers: Customer[];
  orders: Order[];
}

export const WEEK = { from: '2026-11-02', to: '2026-11-08' };

export const START_SQL = `SELECT o.id, c.name AS customer, o.total
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.placed_on BETWEEN '${WEEK.from}' AND '${WEEK.to}'
ORDER BY o.id;`;

export const SCHEMA_SQL = `CREATE TABLE customers (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);

CREATE TABLE orders (
  id          INTEGER PRIMARY KEY,
  -- Set when the buyer was signed in to an account.
  customer_id INTEGER REFERENCES customers (id),
  placed_on   TEXT NOT NULL,           -- YYYY-MM-DD
  total       DECIMAL(10, 2) NOT NULL  -- euros
);`;

/** The data that the learner sees on the map. */
export const VISIBLE_DATA: DataSet = {
  customers: [
    { id: 3, name: 'Mara Lindqvist', email: 'mara@example.com' },
    { id: 5, name: 'Tobias Renn', email: 'tobias@example.com' },
    { id: 7, name: 'Ines Okafor', email: 'ines@example.com' },
    { id: 9, name: 'Yusuf Adeyemi', email: 'yusuf@example.com' },
    { id: 11, name: 'Priya Nair', email: 'priya@example.com' },
  ],
  orders: [
    { id: 1040, customerId: 5, placedOn: '2026-11-01', total: 52 },
    { id: 1041, customerId: 7, placedOn: '2026-11-02', total: 84 },
    { id: 1042, customerId: 3, placedOn: '2026-11-02', total: 129.5 },
    { id: 1043, customerId: null, placedOn: '2026-11-03', total: 46 },
    { id: 1044, customerId: 5, placedOn: '2026-11-04', total: 212 },
    { id: 1045, customerId: 7, placedOn: '2026-11-05', total: 18.9 },
    { id: 1046, customerId: null, placedOn: '2026-11-06', total: 75 },
    { id: 1047, customerId: 9, placedOn: '2026-11-07', total: 64.2 },
    { id: 1048, customerId: 3, placedOn: '2026-11-08', total: 39 },
    { id: 1049, customerId: 11, placedOn: '2026-11-09', total: 27.5 },
  ],
};

/**
 * Same tables with other rows. It catches solutions that only fit the visible data:
 * fixed order ids, grouping by name (two customers share one), and wrong handling
 * of the first and last day of the week.
 */
export const SECOND_DATA: DataSet = {
  customers: [
    { id: 1, name: 'Ana Costa', email: 'ana@example.com' },
    { id: 2, name: 'Ana Costa', email: 'ana.costa@example.com' },
    { id: 4, name: 'Lukas Berg', email: 'lukas@example.com' },
    { id: 6, name: 'Noor Haddad', email: 'noor@example.com' },
  ],
  orders: [
    { id: 2001, customerId: null, placedOn: '2026-11-01', total: 15 },
    { id: 2002, customerId: null, placedOn: '2026-11-02', total: 31.4 },
    { id: 2003, customerId: 1, placedOn: '2026-11-02', total: 60 },
    { id: 2004, customerId: 2, placedOn: '2026-11-03', total: 60 },
    { id: 2005, customerId: 1, placedOn: '2026-11-05', total: 0 },
    { id: 2006, customerId: null, placedOn: '2026-11-08', total: 99.9 },
    { id: 2007, customerId: 4, placedOn: '2026-11-08', total: 12.35 },
    { id: 2008, customerId: null, placedOn: '2026-11-09', total: 44 },
  ],
};

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function setupScript({ customers, orders }: DataSet): string {
  return [
    'PRAGMA foreign_keys = ON;',
    SCHEMA_SQL,
    ...customers.map((c) => `INSERT INTO customers VALUES (${c.id}, ${quote(c.name)}, ${quote(c.email)});`),
    ...orders.map((o) => `INSERT INTO orders VALUES (${o.id}, ${o.customerId ?? 'NULL'}, ${quote(o.placedOn)}, ${o.total});`),
  ].join('\n');
}

export const inWeek = (order: Order) => order.placedOn >= WEEK.from && order.placedOn <= WEEK.to;
