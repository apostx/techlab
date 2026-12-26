import type { GlossaryEntry } from './types';

/**
 * Definitions shared by all scenarios. Written with the Explanation Planning skill:
 * reader new to the topic but an experienced developer, B1 English, concrete behaviour first.
 * A definition must not give away the cause of a scenario's problem.
 */
export const GLOSSARY = {
  primaryKey: {
    name: 'Primary key',
    short: 'The column that identifies one row in a table. No two rows can have the same value in it. In orders, the primary key is id: the value 1044 always means one specific order.',
    more: 'Other tables use this value to point to the row. That is why it should not change after the row is created.',
  },
  foreignKey: {
    name: 'Foreign key',
    short: 'A column that stores the primary key of a row in another table. In orders, customer_id stores the id of a row in customers. This is how an order points to its customer.',
    more: 'The database can check this link when a row is saved: it then rejects a customer_id that does not exist in customers.',
    example: 'customer_id INTEGER REFERENCES customers (id)',
  },
  join: {
    name: 'JOIN',
    short: 'Combines rows from two tables into one result. For each order, the database looks for a customer row that meets the condition after ON. It then puts the columns of both rows into one result row.',
    more: 'JOIN is the short form of INNER JOIN. The condition usually compares a foreign key with the primary key that it points to. If two customer rows met the condition for one order, the result would contain that order twice.',
    example: 'FROM orders o\nJOIN customers c ON c.id = o.customer_id',
  },
  null: {
    name: 'NULL',
    short: 'Marks that a row has no value in a column. NULL is different from the number 0 and from an empty text.',
    more: 'A comparison with NULL is never true, not even NULL = NULL. To find rows without a value, use IS NULL.',
    example: 'WHERE email IS NULL',
  },
  leftJoin: {
    name: 'LEFT JOIN',
    short: 'Combines two tables like JOIN, but keeps every row of the first table, the one written before LEFT JOIN. If no row of the second table meets the condition, the result row has NULL in the columns of the second table.',
    example: 'FROM orders o\nLEFT JOIN customers c ON c.id = o.customer_id',
  },
  coalesce: {
    name: 'COALESCE',
    short: 'A function that returns the first of its arguments that is not NULL. With a column and a fixed text, it returns the column value if there is one, and the text if there is not.',
    example: "COALESCE(c.name, 'Guest')",
  },
} satisfies Record<string, GlossaryEntry>;

export type TermId = keyof typeof GLOSSARY;
