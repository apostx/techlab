import type { SqlValue } from '../../../../platform/sql';

export interface Order {
  customer: string;
  /** In euros. Null until the price is known. */
  total: number | null;
}

export type Version = 'v1' | 'v2' | 'v3';

export interface Phase {
  /** The step of the learner that runs at the start of this phase. */
  step: 1 | 2 | 3 | null;
  /** The versions of the app that run during this phase. Each one saves an order and then reads all orders. */
  versions: Version[];
}

/** The release plan. Two versions run at the same time while the servers restart one after the other. */
export const PHASES: Phase[] = [
  { step: 1, versions: ['v1'] },
  { step: null, versions: ['v1', 'v2'] },
  { step: 2, versions: ['v2'] },
  { step: null, versions: ['v2', 'v3'] },
  { step: 3, versions: ['v3'] },
];

export interface DataSet {
  /** Orders from the time before the release. */
  existing: Order[];
  /** One new order for each phase and version, in this order. */
  incoming: Order[];
}

/** 19.99, 8.2 and 1.15 cannot be stored exactly. Multiplied by 100, they are a little too small. */
export const VISIBLE_DATA: DataSet = {
  existing: [
    { customer: 'Nils', total: 19.99 },
    { customer: 'Ruth', total: 45 },
    { customer: 'Omar', total: null },
    { customer: 'Lucy', total: 8.2 },
  ],
  incoming: [
    { customer: 'Mia', total: 12.5 },
    { customer: 'Jan', total: 31.4 },
    { customer: 'Zoe', total: 7.25 },
    { customer: 'Ali', total: 60 },
    { customer: 'Eva', total: 14.8 },
    { customer: 'Tom', total: 22.1 },
    { customer: 'Ida', total: 5.5 },
  ],
};

export const SECOND_DATA: DataSet = {
  existing: [
    { customer: 'Vera', total: 0.29 },
    { customer: 'Paul', total: 1234567.89 },
    { customer: 'Hana', total: 1.15 },
    { customer: 'Finn', total: 0 },
    { customer: 'Cleo', total: null },
    { customer: 'Bo', total: 4.35 },
  ],
  incoming: [
    { customer: 'Sam', total: 16.1 },
    { customer: 'Amy', total: null },
    { customer: 'Rob', total: 2.01 },
    { customer: 'Kim', total: 0.57 },
    { customer: 'Leo', total: null },
    { customer: 'Uma', total: 9.95 },
    { customer: 'Gus', total: 1.1 },
  ],
};

export const SCHEMA_SQL = `CREATE TABLE orders (
  id       INTEGER PRIMARY KEY,
  customer TEXT NOT NULL,
  -- In euros, for example 19.99.
  -- NULL until the price is known.
  total    REAL
);`;

const toCents = (total: number | null) => (total === null ? null : Math.round(total * 100));

interface Statements {
  read: string;
  save: string;
  values: (order: Order) => Record<string, SqlValue>;
}

/** The statements of each version. The page runs them, and the files of the versions show them. */
export const STATEMENTS: Record<Version, Statements> = {
  v1: {
    read: `SELECT id, customer, total
    FROM orders`,
    save: `INSERT INTO orders (customer, total)
    VALUES (:customer, :total)`,
    values: ({ customer, total }) => ({ customer, total }),
  },
  v2: {
    read: `SELECT id, customer,
      COALESCE(total_cents, ROUND(total * 100))
        / 100.0 AS total
    FROM orders`,
    save: `INSERT INTO orders
      (customer, total, total_cents)
    VALUES (:customer, :total, :cents)`,
    values: ({ customer, total }) => ({ customer, total, cents: toCents(total) }),
  },
  v3: {
    read: `SELECT id, customer,
      total_cents / 100.0 AS total
    FROM orders`,
    save: `INSERT INTO orders (customer, total_cents)
    VALUES (:customer, :cents)`,
    values: ({ customer, total }) => ({ customer, cents: toCents(total) }),
  },
};

const COMMENTS: Record<Version, string> = {
  v1: '// The version that runs today. It knows only the old column.',
  v2: '// Writes both columns. If the new one is empty,\n// it reads the old one.',
  v3: '// Knows only the new column.',
};

export function versionFile(version: Version): string {
  const { read, save, values } = STATEMENTS[version];
  const cents = version === 'v1' ? '' : '\n// The price can still be unknown.\nconst toCents = (total) =>\n  total === null ? null : Math.round(total * 100);\n';
  const names = Object.keys(values({ customer: '', total: null })).map((name) => (name === 'cents' ? 'cents: toCents(total)' : name));
  return `import { app } from './app.js';
import { db } from './db.js';

${COMMENTS[version]}
${cents}
app.get('/orders', (req, res) => {
  res.json(db.prepare(\`
    ${read}\`).all());
});

app.post('/orders', (req, res) => {
  const { customer, total } = req.body;

  db.prepare(\`
    ${save}\`)
    .run({ ${names.join(', ')} });

  res.sendStatus(201);
});
`;
}

export const START_SQL = `-- step 1: before v2 starts, v1 is running
ALTER TABLE orders ADD COLUMN total_cents INTEGER;
UPDATE orders SET total_cents = ROUND(total * 100);
ALTER TABLE orders DROP COLUMN total;

-- step 2: v1 is gone, only v2 is running


-- step 3: v2 is gone, only v3 is running

`;
