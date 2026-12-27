import { START_JS } from './data';

/** Calculates in the database, but still decides with a number that can be old. */
export const NO_CONDITION = START_JS.replace("'UPDATE products SET stock = ? WHERE id = ?',\n    stock - quantity", "'UPDATE products SET stock = stock - ? WHERE id = ?',\n    quantity");

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS.replace(
  START_JS.slice(START_JS.indexOf('  const { stock }'), START_JS.indexOf('  await db.run(`')),
  `  const { changes } = await db.run(\`
    UPDATE products SET stock = stock - ?
    WHERE id = ? AND stock >= ?\`,
    quantity, product, quantity);
  if (changes === 0) {
    return res.status(409).json({ error: 'Sold out' });
  }

`,
);
