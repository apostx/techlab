import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { checkSolution } from './checks';
import { PHASES, SECOND_DATA, START_SQL, STATEMENTS, versionFile, VISIBLE_DATA, type Version } from './data';
import { migrate } from './migrate';
import { FILLED_TOO_EARLY, FIXED } from './solutions';

async function run(script: string) {
  const SQL = await initSqlJs();
  const [visible, second] = [VISIBLE_DATA, SECOND_DATA].map((data) => migrate(SQL, { script, data }));
  if (!visible!.ok) throw new Error(visible!.error);
  return { phases: visible!.phases, ...summarize(checkSolution(visible!.phases, second!)) };
}

const PASS = Array(4).fill('pass');
const steps = (...parts: string[]) => parts.map((part, i) => `-- step ${i + 1}\n${part}`).join('\n');
const ADD = 'ALTER TABLE orders ADD COLUMN total_cents INTEGER;';
const FILL = 'UPDATE orders SET total_cents = ROUND(total * 100);';
const DROP = 'ALTER TABLE orders DROP COLUMN total;';

describe('test data', () => {
  it('has one new order for each phase and version', () => {
    const count = PHASES.flatMap(({ versions }) => versions).length;
    expect([VISIBLE_DATA, SECOND_DATA].map(({ incoming }) => incoming.length)).toEqual([count, count]);
  });

  it('shows the statements that the page runs', () => {
    for (const version of ['v1', 'v2', 'v3'] as Version[]) {
      expect(versionFile(version)).toContain(STATEMENTS[version].read);
      expect(versionFile(version)).toContain(STATEMENTS[version].save);
    }
  });
});

describe('initial state', () => {
  it('stops the versions that need the old column', async () => {
    const { statuses, detail, phases } = await run(START_SQL);
    expect(statuses).toEqual(['fail', 'fail', 'pass', 'waiting']);
    expect(detail('works')).toBe('Phase 1: v1 cannot save an order: table orders has no column named total.');
    expect(detail('totals')).toBe('Phase 4: v3 does not show the order of Mia.');
    expect(phases.map(({ requests }) => requests.filter(({ error }) => !error).length)).toEqual([0, 0, 0, 2, 2]);
  });
});

describe('valid solutions', () => {
  it.each([
    ['add, copy, remove', FIXED],
    ['copying in the first two steps', steps(ADD + FILL, FILL, DROP)],
    ['a trigger for the orders of v1', steps(`${ADD} ${FILL} CREATE TRIGGER fill AFTER INSERT ON orders WHEN NEW.total_cents IS NULL BEGIN UPDATE orders SET total_cents = ROUND(NEW.total * 100) WHERE id = NEW.id; END;`, '', `DROP TRIGGER fill; ${DROP}`)],
    ['a new table at the end', steps(ADD, FILL, `CREATE TABLE next (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER);
      INSERT INTO next SELECT id, customer, total_cents FROM orders; DROP TABLE orders; ALTER TABLE next RENAME TO orders;`)],
  ])('accepts %s', async (_name, script) => {
    const { statuses, phases } = await run(script);
    expect(statuses).toEqual(PASS);
    expect(phases[4]!.table.rows[0]).toEqual([1, 'Nils', 1999]);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices totals that were copied before v1 stopped', async () => {
    const { statuses, detail } = await run(FILLED_TOO_EARLY);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'waiting']);
    expect(detail('totals')).toBe('Phase 4: v3 shows no total instead of €12.50 for the order of Mia.');
  });

  it('notices a lost cent and an invented total', async () => {
    expect((await run(steps(ADD, 'UPDATE orders SET total_cents = CAST(total * 100 AS INTEGER);', DROP))).detail('totals')).toBe('Phase 3: v2 shows €19.98 instead of €19.99 for the order of Nils.');
    expect((await run(steps(ADD, 'UPDATE orders SET total_cents = COALESCE(ROUND(total * 100), 0);', DROP))).detail('totals')).toBe('Phase 3: v2 shows €0.00 instead of no total for the order of Omar.');
  });

  it('notices cents that are not whole numbers', async () => {
    const { statuses, detail } = await run(steps(ADD, 'UPDATE orders SET total_cents = total * 100;', DROP));
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'waiting']);
    expect(detail('schema')).toBe('For the order of Nils, total_cents is 1998.9999999999998. This is not a whole number.');
  });

  it('notices a column that is removed too early, or never', async () => {
    const early = await run(steps(ADD, FILL + DROP, ''));
    expect(early.statuses).toEqual(['fail', 'fail', 'pass', 'waiting']);
    expect(early.detail('works')).toContain('Phase 3: v2 cannot save an order');
    const never = await run(steps(ADD, FILL, ''));
    expect(never.statuses).toEqual(['pass', 'pass', 'fail', 'waiting']);
    expect(never.detail('schema')).toBe('The table still has the column total.');
  });

  it('stops the release after a step that fails, and removes its changes', async () => {
    const { statuses, detail, phases } = await run(steps(ADD, `${FILL} UPDATE orders SET price = 1;`, DROP));
    expect(statuses).toEqual(['fail', 'pass', 'fail', 'waiting']);
    expect(detail('works')).toBe('Step 2 failed, so the release stopped: no such column: price.');
    expect(phases).toHaveLength(3);
    expect(phases[2]!.table.rows[0]).toEqual([1, 'Nils', 19.99, null]);
    expect(phases[2]!.requests.every(({ error }) => !error)).toBe(true);
  });

  it('reports a transaction inside a step, missing lines and a missing table', async () => {
    expect((await run(steps(`BEGIN; ${ADD} COMMIT;`, FILL, DROP))).detail('works')).toContain('cannot start a transaction within a transaction');
    await expect(run('ALTER TABLE orders ADD COLUMN total_cents INTEGER;')).rejects.toThrow('three lines');
    await expect(run(steps('', '', 'DROP TABLE orders;'))).rejects.toThrow('The table orders is gone.');
  });
});
