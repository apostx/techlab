import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { runJob } from '../../engine/run';
import { checkSolution, readResult } from './checks';
import { createJob, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';
import { FIXED, ONLY_BACKUP } from './solutions';

async function run(script: string) {
  const SQL = await initSqlJs();
  const result = readResult(VISIBLE_DATA, runJob(SQL, createJob(script, VISIBLE_DATA)));
  if (!result.ok) throw new Error(result.error);
  return summarize(checkSolution(result, runJob(SQL, createJob(script, SECOND_DATA))));
}

const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('brings back the prices, but loses everything else from today', async () => {
    const { statuses, detail } = await run(START_SQL);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'waiting']);
    expect(detail('log')).toBe('Helmet costs €59.00 now. In the app, the price was set to €55.00 at 09:30.');
    expect(detail('rest')).toBe('The shop had 4 of City bike before the script, and 5 after it.');
    expect(detail('products')).toBe('Rain cape and Gloves are no longer in the shop.');
  });

  it('leaves the damage without a script', async () => {
    const { statuses, detail } = await run('SELECT 1;');
    expect(statuses).toEqual(['fail', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('backup')).toBe('City bike costs €49.00 now. In the backup, it was €649.00.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['one UPDATE with the log and the backup', FIXED],
    ['first the backup, then the log', `${ONLY_BACKUP}
      UPDATE products SET price = (SELECT price FROM price_log l WHERE l.product_id = products.id ORDER BY changed_at DESC LIMIT 1)
      WHERE id IN (SELECT product_id FROM price_log);`],
    ['UPDATE … FROM with a window function', `
      WITH latest AS (SELECT product_id, price, ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY changed_at DESC) AS place FROM price_log),
      prices AS (SELECT p.id, COALESCE(l.price, b.price) AS price FROM products p LEFT JOIN latest l ON l.product_id = p.id AND l.place = 1 LEFT JOIN backup_products b ON b.id = p.id)
      UPDATE products SET price = prices.price FROM prices WHERE prices.id = products.id;`],
  ])('accepts %s', async (_name, script) => {
    expect((await run(script)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices that price changes of today are lost', async () => {
    const { statuses, detail } = await run(ONLY_BACKUP);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('log')).toBe('Helmet costs €59.00 now. In the app, the price was set to €55.00 at 09:30.');
  });

  it('notices the first change of a day instead of the last', async () => {
    const { statuses, detail } = await run(FIXED.replace('changed_at DESC', 'changed_at'));
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('log')).toBe('Folding lock costs €42.00 now. In the app, the price was set to €44.00 at 11:45.');
  });

  it('notices a deleted product that comes back', async () => {
    const { detail } = await run(`${FIXED} INSERT OR IGNORE INTO products SELECT * FROM backup_products;`);
    expect(detail('products')).toBe('Pump was deleted today, but it is in the shop again.');
  });

  it('notices a script that only looks at the highest price or at the wrong statement', async () => {
    expect((await run(FIXED.replace('ORDER BY changed_at DESC', 'ORDER BY price DESC'))).statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'fail']);
    expect((await run(`${FIXED.replace(/;\s*$/, '')} WHERE price = 4900;`)).detail('second')).toContain('With other products, this check fails');
  });

  it('reports the message of SQLite', async () => {
    await expect(run(ONLY_BACKUP.replace(/WHERE id IN .*;/, ';'))).rejects.toThrow('SQLite: NOT NULL constraint failed: products.price');
    await expect(run('DROP TABLE products;')).rejects.toThrow('This page cannot read the table products any more.');
  });
});
