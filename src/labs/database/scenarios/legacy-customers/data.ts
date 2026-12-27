import { insertRows } from '../../../../platform/sql';
import type { SqlJob } from '../../engine/run';

/** A record of the old table, exactly as it was typed. */
export interface OldRecord {
  id: number;
  name: string;
  email: string | null;
  joined: string | null;
  points: number;
}

const record = (id: number, name: string, email: string | null, joined: string | null, points: number): OldRecord => ({ id, name, email, joined, points });

export const VISIBLE_DATA: OldRecord[] = [
  record(1, 'Anna Berg', 'anna@mail.example', '2019-03-14', 120),
  record(2, 'Paul Stone', 'paul@mail.example', '02.11.2018', 40),
  record(3, 'Anna Lind', ' Anna@Mail.example ', '05.01.2017', 30),
  record(4, 'Mia Falk', 'mia@mail.example', '21.06.2020', 75),
  record(5, 'Paul Stone', 'p.stone@mail.example', '2021-08-30', 15),
  record(6, 'Otto Hale', 'unknown', '2016-05-09', 60),
  record(7, 'Mia Falk', 'mia@mail.example', '2022-02-01', 25),
  record(8, 'Rosa Vale', 'ROSA@mail.example', null, 5),
  record(9, 'Karl Moss', null, '11.12.2015', 90),
  record(10, 'Rosa Vale', 'rosa@mail.example', '03.04.2019', 10),
];

/** Groups of three, two unusable records with the same text, and one name for three different people. */
export const SECOND_DATA: OldRecord[] = [
  record(21, 'Lena Voss', 'LENA@post.example', '30.12.2021', 7),
  record(22, 'Ben Ray', '-', '2020-01-01', 50),
  record(24, 'Lena Voss', 'lena@post.example  ', '01.02.2020', 11),
  record(25, 'Tim Hook', 'tim@post.example', null, 0),
  record(27, 'Lena Marsh', '  lena@post.example', '2020-01-31', 13),
  record(28, 'Ada Finch', '-', '09.09.2019', 8),
  record(31, 'Tim Hook', 'tim.hook@post.example', '12.10.2023', 33),
  record(33, 'Noor Said', '', '2018-07-07', 21),
  record(34, 'Tim Hook', 'hook@post.example', '2017-10-12', 2),
  record(36, 'Ivo Dahl', 'ivo@post.example', '31.01.2022', 9),
  record(38, 'Ivo Dahl', 'Ivo@post.example', '01.12.2021', 9),
  record(39, 'Gina Poe', '   ', null, 4),
];

export const SCHEMA_SQL = `-- The old table. Nobody checked its values.
CREATE TABLE old_customers (
  id     INTEGER PRIMARY KEY,
  name   TEXT NOT NULL,
  email  TEXT,
  -- 2019-03-14 or 14.03.2019
  joined TEXT,
  points INTEGER NOT NULL
);

-- The new table: one row for each email address.
CREATE TABLE customers (
  id     INTEGER PRIMARY KEY,
  -- If the old records differ, one of their names.
  name   TEXT NOT NULL,
  -- In lower case, without spaces around it.
  email  TEXT NOT NULL UNIQUE,
  -- The earliest date, always like 2019-03-14.
  joined TEXT,
  -- The sum of all old records.
  points INTEGER NOT NULL
);

-- Which customer an old record belongs to.
CREATE TABLE moved (
  old_id      INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL
);

-- Old records without an @ in their email.
-- A person will look at them later.
CREATE TABLE rejected (
  old_id INTEGER PRIMARY KEY,
  reason TEXT NOT NULL
);`;

export const START_SQL = `INSERT OR IGNORE INTO customers
  (name, email, joined, points)
SELECT name, email, joined, points
FROM old_customers
WHERE email IS NOT NULL;

INSERT INTO moved (old_id, customer_id)
SELECT old.id, customers.id
FROM old_customers AS old
JOIN customers ON customers.email = old.email;
`;

export const createJob = (script: string, records: OldRecord[]): SqlJob => ({
  setup: `${SCHEMA_SQL}\n${insertRows('old_customers', records.map((row) => ({ ...row })))}`,
  script,
  after: [
    'SELECT id, name, email, joined, points FROM customers ORDER BY id',
    'SELECT old_id, customer_id FROM moved ORDER BY old_id',
    'SELECT old_id, reason FROM rejected ORDER BY old_id',
  ],
});
