import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { runJob } from '../../engine/run';
import { checkSolution, readResult } from './checks';
import { createJob, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';
import { FIXED, LOSES_CASH } from './solutions';

async function run(script: string) {
  const SQL = await initSqlJs();
  const visible = readResult(VISIBLE_DATA, runJob(SQL, createJob(script, VISIBLE_DATA)));
  if (!visible.ok) throw new Error(visible.error);
  return { rows: visible.deliveries.map((delivery) => delivery.row), ...summarize(checkSolution(visible, runJob(SQL, createJob(script, SECOND_DATA)))) };
}

const PASS = Array(4).fill('pass');
const UNIQUE = (columns: string) => `CREATE UNIQUE INDEX u ON payments (${columns});`;
const CLEAN = FIXED.split('CREATE')[0]!;

describe('initial state', () => {
  it('saves repeated messages twice', async () => {
    const { rows, statuses, detail } = await run(START_SQL);
    expect(rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(statuses).toEqual(['fail', 'fail', 'pass', 'waiting']);
    expect(detail('old')).toBe('The card payment P-502 of €25.00 for order 72 is saved 2 times.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['DELETE and a unique index', FIXED],
    ['a new table with a constraint', `CREATE TABLE copy (id INTEGER PRIMARY KEY, provider TEXT NOT NULL, provider_ref TEXT, order_id INTEGER NOT NULL, amount REAL NOT NULL, UNIQUE (provider, provider_ref));
      INSERT OR IGNORE INTO copy SELECT * FROM payments;
      DROP TABLE payments;
      ALTER TABLE copy RENAME TO payments;`],
    ['a partial index and EXISTS', `DELETE FROM payments WHERE EXISTS (SELECT 1 FROM payments p WHERE p.provider = payments.provider AND p.provider_ref = payments.provider_ref AND p.id < payments.id);
      CREATE UNIQUE INDEX u ON payments (provider_ref, provider) WHERE provider_ref IS NOT NULL;`],
    ['keeping the last row', FIXED.replace('MIN(id)', 'MAX(id)')],
  ])('accepts %s', async (_name, script) => {
    expect((await run(script)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices lost payments in cash', async () => {
    const { statuses, detail } = await run(LOSES_CASH);
    expect(statuses).toEqual(['fail', 'pass', 'pass', 'waiting']);
    expect(detail('old')).toBe('The cash payment of €10.00 for order 73 is not in the table any more.');
  });

  it('notices a script that only cleans up', async () => {
    expect((await run(CLEAN)).statuses).toEqual(['pass', 'fail', 'pass', 'waiting']);
  });

  it('notices rules that refuse real payments', async () => {
    const byAmount = await run(`DELETE FROM payments WHERE id NOT IN (SELECT MIN(id) FROM payments GROUP BY order_id, amount); ${UNIQUE('order_id, amount')}`);
    expect(byAmount.statuses).toEqual(['fail', 'pass', 'fail', 'waiting']);
    const byReference = await run(`DELETE FROM payments WHERE id IN (3, 6); ${UNIQUE('provider_ref')}`);
    expect(byReference.detail('new')).toBe('The wallet payment P-502 of €32.50 for order 75 is not in the table. The database refused it.');
  });

  it('refuses fixed ids', async () => {
    const { statuses } = await run(`DELETE FROM payments WHERE id = 3; ${UNIQUE('provider, provider_ref')}`);
    expect(statuses).toEqual(PASS.with(3, 'fail'));
  });

  it('reports an index that existing rows prevent, and a missing table', async () => {
    await expect(run(UNIQUE('provider, provider_ref'))).rejects.toThrow('SQLite: UNIQUE constraint failed: payments.provider, payments.provider_ref');
    await expect(run('DROP TABLE payments;')).rejects.toThrow('The shop can no longer read its payments.');
  });
});
