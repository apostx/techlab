import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { checkSolution } from './checks';
import { SCHEMA_SQL, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';
import { counted, measure } from './measure';
import { CUSTOMER_ONLY, FIXED } from './solutions';

async function run(script: string) {
  const SQL = await initSqlJs();
  const [visible, second] = [VISIBLE_DATA, SECOND_DATA].map((data) => measure(SQL, { data, script }));
  if (!visible!.ok) throw new Error(visible!.error);
  const reads = visible!.measurements.map((measurement) => measurement.rowsRead);
  return { plans: visible!.measurements.map((measurement) => measurement.plan), reads, ...summarize(checkSolution(visible!, second!)) };
}

const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('reads the whole table for every page', async () => {
    const { reads, plans, statuses, detail } = await run(START_SQL);
    expect(reads).toEqual([20000, 20000, 20000, 1]);
    expect(plans[0]).toEqual(['SCAN orders', 'USE TEMP B-TREE FOR ORDER BY']);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'waiting']);
    expect(detail('first')).toBe('For “history, customer 42”, SQLite read 20,000 rows to return 20.');
  });
});

it('counts rows without a change to the plan', async () => {
  const db = new (await initSqlJs()).Database();
  db.create_function('seen', (_id: number) => 1);
  const plan = (sql: string) => db.exec(`EXPLAIN QUERY PLAN ${sql}`)[0]!.values.map((row) => row[3]);
  for (const script of ['', FIXED, CUSTOMER_ONLY, 'CREATE INDEX a ON orders (placed_at, customer_id)', 'CREATE INDEX a ON orders (customer_id, placed_at, total)']) {
    db.run(`DROP TABLE IF EXISTS orders; ${SCHEMA_SQL} ${script}`);
    for (const { sql } of VISIBLE_DATA.requests) expect(plan(counted(sql))).toEqual(plan(sql));
  }
});

describe('valid solutions', () => {
  it.each([
    ['customer and time', FIXED],
    ['descending time', 'CREATE INDEX a ON orders (customer_id, placed_at DESC)'],
    ['all columns of the answer', 'CREATE INDEX a ON orders (customer_id, placed_at, total);'],
    ['a second index that is not needed', FIXED + CUSTOMER_ONLY],
  ])('accepts an index with %s', async (_name, script) => {
    const { reads, statuses } = await run(script);
    expect(reads).toEqual([20, 20, 20, 1]);
    expect(statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices an index without the time, which is good only for small customers', async () => {
    const { reads, plans, statuses, detail } = await run(CUSTOMER_ONLY);
    expect(reads[0]).toBeLessThan(100);
    expect(plans[1]).toEqual(['SEARCH orders USING INDEX orders_customer (customer_id=?)', 'USE TEMP B-TREE FOR ORDER BY']);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'waiting']);
    expect(detail('first')).toMatch(/For “history, customer 7”, SQLite read 6,0\d\d rows to return 20\./);
  });

  it.each(['placed_at', 'placed_at, customer_id', 'status, customer_id, placed_at'])('notices the wrong columns: %s', async (columns) => {
    const { statuses, detail } = await run(`CREATE INDEX a ON orders (${columns});`);
    expect(statuses[1]).toBe('fail');
    expect(detail('first')).toContain('“history, customer 42”');
  });

  it('notices an index for every column', async () => {
    const { statuses, detail } = await run(`${FIXED} CREATE INDEX a ON orders (placed_at); CREATE INDEX b ON orders (status);`);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('writes')).toContain('The table has 3 indexes.');
  });

  it('notices changed data and an index for one customer', async () => {
    expect((await run(`${FIXED} DELETE FROM orders WHERE id % 2 = 0;`)).detail('results')).toBe('The answer for “history, customer 7” changed.');
    const partial = await run(`CREATE INDEX a ON orders (customer_id, placed_at) WHERE customer_id = 7; CREATE INDEX b ON orders (customer_id, placed_at) WHERE customer_id = 42;`);
    expect(partial.statuses).toEqual(PASS.with(4, 'fail'));
  });

  it('reports a mistake in the script', async () => {
    await expect(run('CREATE INDEX a ON orders (customer);')).rejects.toThrow('no such column: customer');
  });
});
