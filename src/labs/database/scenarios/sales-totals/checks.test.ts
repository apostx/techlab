import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { runJob } from '../../engine/run';
import { checkSolution, measureAddition, readReport } from './checks';
import { SECOND_DATA, setupScript, START_SQL, VISIBLE_DATA, withoutOrder } from './data';

let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs();
});

function reportFor(script: string, data = VISIBLE_DATA) {
  const outcome = runJob(SQL, { setup: setupScript(data), script });
  if (!outcome.ok) throw new Error(outcome.error);
  return readReport(outcome.result);
}

function run(script: string) {
  const checks = checkSolution(reportFor(script), runJob(SQL, { setup: setupScript(SECOND_DATA), script }));
  return { statuses: checks.map((check) => check.status), detail: (id: string) => checks.find((check) => check.id === id)!.detail };
}

function additionOf(id: number, script: string) {
  return measureAddition(VISIBLE_DATA.orders.find((order) => order.id === id)!, reportFor(script), reportFor(script, withoutOrder(VISIBLE_DATA, id)));
}

const PASS = Array(5).fill('pass');
const FIXED = `SELECT o.country, COUNT(*) AS orders, SUM(i.items) AS items, SUM(o.total) AS revenue
FROM orders o
JOIN (SELECT order_id, SUM(quantity) AS items FROM order_items GROUP BY order_id) i ON i.order_id = o.id
GROUP BY o.country`;

describe('initial state', () => {
  it('fails for the reason in the situation: €1,246.90 in place of €633.40', () => {
    const { statuses, detail } = run(START_SQL);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'fail', 'waiting']);
    expect(detail('orders')).toBe('The report shows 6 orders for Portugal. The orders table has 3. Also wrong: Ireland.');
    expect(detail('revenue')).toBe('The report shows €795.00 for Portugal. The payment provider received €311.00. Also wrong: Ireland.');
    const report = reportFor(START_SQL);
    expect(report.ok && report.rows.reduce((sum, row) => sum + row.revenue!, 0)).toBeCloseTo(1246.9);
    expect(VISIBLE_DATA.orders.reduce((sum, order) => sum + order.total, 0)).toBeCloseTo(633.4);
  });
});

describe('valid solutions', () => {
  it.each([
    ['a subquery that groups the items', FIXED],
    ['WITH', `WITH i AS (SELECT order_id, SUM(quantity) AS items FROM order_items GROUP BY order_id)
      SELECT o.country, COUNT(DISTINCT o.id) AS orders, SUM(i.items) AS items, SUM(o.total) AS revenue FROM orders o LEFT JOIN i ON i.order_id = o.id GROUP BY o.country`],
    ['a subquery in SELECT', 'SELECT country, COUNT(*) AS orders, SUM((SELECT SUM(quantity) FROM order_items WHERE order_id = o.id)) AS items, SUM(total) AS revenue FROM orders o GROUP BY country'],
    ['one row for each order before the groups', `SELECT country, COUNT(*) AS orders, SUM(items) AS items, SUM(total) AS revenue
      FROM (SELECT o.country, o.total, SUM(i.quantity) AS items FROM orders o JOIN order_items i ON i.order_id = o.id GROUP BY o.id) GROUP BY country`],
    ['two reports that are joined', `SELECT a.country, orders, items, revenue
      FROM (SELECT country, COUNT(*) AS orders, SUM(total) AS revenue FROM orders GROUP BY country) a
      JOIN (SELECT o.country, SUM(i.quantity) AS items FROM orders o JOIN order_items i ON i.order_id = o.id GROUP BY o.country) b ON b.country = a.country`],
    ['a share of the total for each item row', `SELECT country, COUNT(DISTINCT id) AS orders, SUM(quantity) AS items, ROUND(SUM(share), 2) AS revenue
      FROM (SELECT o.id, o.country, i.quantity, o.total / COUNT(*) OVER (PARTITION BY o.id) AS share FROM orders o JOIN order_items i ON i.order_id = o.id) GROUP BY country`],
  ])('accepts %s', (_name, script) => {
    expect(run(script).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('sees that COUNT(DISTINCT) corrects only the number of orders', () => {
    expect(run(START_SQL.replace('COUNT(*)', 'COUNT(DISTINCT o.id)')).statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
  });

  it('finds the order that SUM(DISTINCT) loses', () => {
    const { statuses, detail } = run(START_SQL.replace('COUNT(*)', 'COUNT(DISTINCT o.id)').replace('SUM(o.total)', 'SUM(DISTINCT o.total)'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('revenue')).toBe('The report shows €45.00 for Sweden. The payment provider received €90.00.');
  });

  it('notices when the items count item rows, not pieces', () => {
    const { detail } = run(FIXED.replace('SUM(quantity)', 'COUNT(*)'));
    expect(detail('items')).toBe('The report shows 6 items for Portugal. Its orders contain 13. Also wrong: Ireland.');
  });

  it('notices items that are lost with DISTINCT only in the second data set', () => {
    const { statuses, detail } = run(FIXED.replace('FROM order_items', 'FROM (SELECT DISTINCT order_id, product, quantity FROM order_items)'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'fail']);
    expect(detail('second')).toContain('The report shows 11 items for Austria. Its orders contain 12.');
  });

  it('explains wrong groups, missing countries and other results', () => {
    expect(run(FIXED.replace('GROUP BY o.country', 'GROUP BY o.id')).detail('rows')).toBe('Ireland appears in 3 rows.');
    expect(run(FIXED.replace('GROUP BY o.country', "WHERE o.country <> 'Sweden' GROUP BY o.country")).detail('rows')).toBe('Not in the report: Sweden.');
    expect(run(FIXED.replace('GROUP BY o.country', 'WHERE 1 = 0 GROUP BY o.country')).detail('revenue')).toMatch(/^The report shows nothing for/);
    expect(run('SELECT order_id, SUM(quantity) AS items FROM order_items GROUP BY order_id').detail('orders')).toContain('Not in your result: country, orders, revenue.');
    expect(run(FIXED.replace('SUM(o.total)', "'n/a'")).detail('revenue')).toContain('The report shows no number');
  });
});

describe('what one order adds to the report', () => {
  it('is measured, so it follows from any query', () => {
    expect(additionOf(3102, START_SQL)).toEqual({ orders: 3, revenue: 636 });
    expect(additionOf(3108, START_SQL)).toEqual({ orders: 1, revenue: 39 });
    expect(additionOf(3102, FIXED)).toEqual({ orders: 1, revenue: 212 });
    expect(additionOf(3103, START_SQL.replace('SUM(o.total)', 'SUM(DISTINCT o.total)'))).toEqual({ orders: 1, revenue: 0 });
  });

  it('is unknown for other results', () => {
    expect(additionOf(3102, 'SELECT 1')).toBeNull();
  });
});
