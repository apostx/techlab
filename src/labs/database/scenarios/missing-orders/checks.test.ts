import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_ROWS, runJob } from '../../engine/run';
import { checkSolution } from './checks';
import { SECOND_DATA, setupScript, START_SQL, VISIBLE_DATA } from './data';

let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs();
});

function run(script: string) {
  const visible = runJob(SQL, { setup: setupScript(VISIBLE_DATA), script });
  if (!visible.ok) throw new Error(visible.error);
  const checks = checkSolution(visible.result, runJob(SQL, { setup: setupScript(SECOND_DATA), script }));
  return { statuses: checks.map((check) => check.status), detail: (id: string) => checks.find((check) => check.id === id)!.detail };
}

const PASS = ['pass', 'pass', 'pass', 'pass', 'pass'];
const WEEK_FILTER = "o.placed_on BETWEEN '2026-11-02' AND '2026-11-08'";

describe('initial state', () => {
  it('fails for the reason in the situation: 6 of 8 orders, €547.60 of €668.60', () => {
    const { statuses, detail } = run(START_SQL);
    expect(statuses).toEqual(['fail', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('complete')).toBe('6 of 8 orders returned. Not in the result: 1043, 1046.');
    expect(detail('total')).toBe('Your report: €547.60. Payment provider: €668.60.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['LEFT JOIN with COALESCE', START_SQL.replace('JOIN', 'LEFT JOIN').replace('c.name', "COALESCE(c.name, 'Guest')")],
    ['another label', START_SQL.replace('JOIN', 'LEFT JOIN').replace('c.name', "IFNULL(c.name, 'No account')")],
    ['RIGHT JOIN from customers', `SELECT o.id, COALESCE(c.name, 'Guest') AS customer, o.total FROM customers c RIGHT JOIN orders o ON o.customer_id = c.id WHERE ${WEEK_FILTER}`],
    ['subquery', `SELECT o.id, COALESCE((SELECT name FROM customers WHERE id = o.customer_id), 'Guest') AS customer, o.total FROM orders o WHERE ${WEEK_FILTER}`],
    ['UNION ALL', `SELECT o.id, c.name AS customer, o.total FROM orders o JOIN customers c ON c.id = o.customer_id WHERE ${WEEK_FILTER} UNION ALL SELECT o.id, 'Guest', o.total FROM orders o WHERE o.customer_id IS NULL AND ${WEEK_FILTER}`],
    ['extra column and other column order', `SELECT o.placed_on, o.total AS Total, CASE WHEN c.id IS NULL THEN 'Guest' ELSE c.name END AS Customer, o.id AS ID FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE ${WEEK_FILTER}`],
  ])('accepts %s', (_name, script) => {
    expect(run(script).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('asks for a name after LEFT JOIN alone', () => {
    const { statuses, detail } = run(START_SQL.replace('JOIN', 'LEFT JOIN'));
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('names')).toContain('2 rows have no customer name: 1043, 1046.');
  });

  it('reports orders from other weeks when the filter is gone', () => {
    const { statuses, detail } = run("SELECT o.id, COALESCE(c.name, 'Guest') AS customer, o.total FROM orders o LEFT JOIN customers c ON c.id = o.customer_id");
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'fail', 'waiting']);
    expect(detail('week')).toBe('Not from this week: 1040, 1049.');
  });

  it('reports repeated orders and wrong names when the join condition is gone', () => {
    const { detail } = run(`SELECT o.id, c.name AS customer, o.total FROM orders o CROSS JOIN customers c WHERE ${WEEK_FILTER}`);
    expect(detail('complete')).toContain('appear more than once');
    expect(detail('names')).toContain('does not belong to this customer');
  });

  it('does not accept a real customer for an order without one', () => {
    const { detail } = run(START_SQL.replace('JOIN', 'LEFT JOIN').replace('c.name', "COALESCE(c.name, 'Mara Lindqvist')"));
    expect(detail('names')).toBe('Order 1043 shows Mara Lindqvist, but the order does not belong to this customer.');
  });

  it('finds fixed order ids with the second data set', () => {
    const { statuses, detail } = run(`${START_SQL.replace(/ORDER BY.*/, '')} UNION ALL SELECT id, 'Guest', total FROM orders WHERE id IN (1043, 1046)`);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'fail']);
    expect(detail('second')).toContain('2002, 2006');
  });

  it('explains results that are not a report', () => {
    expect(run('SELECT * FROM customers').detail('complete')).toContain('Not in your result: customer, total.');
    expect(run('-- nothing here').detail('complete')).toBe('The query returned no result table.');
    expect(run(START_SQL.replace('WHERE', 'WHERE 1 = 0 AND')).detail('names')).toBe('The query returned no rows.');
  });
});

describe('runJob', () => {
  const setup = setupScript(VISIBLE_DATA);

  it('starts every run with the original data', () => {
    expect(runJob(SQL, { setup, script: 'DELETE FROM orders; SELECT count(*) FROM orders;' })).toMatchObject({ result: { rows: [[0]] } });
    expect(runJob(SQL, { setup, script: 'SELECT count(*) FROM orders;' })).toMatchObject({ result: { rows: [[10]] } });
  });

  it('returns SQLite errors as text', () => {
    expect(runJob(SQL, { setup, script: 'SELEC 1' })).toEqual({ ok: false, error: 'near "SELEC": syntax error' });
  });

  it('stops reading very large results', () => {
    const outcome = runJob(SQL, { setup, script: 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT x FROM n' });
    expect(outcome).toMatchObject({ ok: true, result: { truncated: true } });
    expect(outcome.ok && outcome.result?.rows).toHaveLength(MAX_ROWS);
  });
});
