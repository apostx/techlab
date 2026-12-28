import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readPages } from './checks';
import { SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';
import { FIXED, LOSES_ORDERS, ONE_LEFT_JOIN } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const pages = readPages(VISIBLE_DATA, visible!.answers);
  return { queries: pages.map(({ answer }) => answer.sql.length), ...summarize(checkSolution(pages, second!)) };
}

const PASS = Array(4).fill('pass');
const route = (body: string) => `import { app } from './app.js';\nimport { db } from './db.js';\napp.get('/orders', (req, res) => {${body}});`;

/** Three queries with a list of ids. SQLite accepts an empty list. */
const lists = (marks: string) => route(`
  const orders = db.prepare('SELECT id, customer_id FROM orders WHERE day = ? ORDER BY id').all(req.query.day);
  const load = (sql, ids) => db.prepare(sql.replace('LIST', ${marks})).all(...ids);
  const customers = load('SELECT id, name FROM customers WHERE id IN (LIST)', orders.map((o) => o.customer_id));
  const items = load('SELECT order_id, product, quantity FROM items WHERE order_id IN (LIST) ORDER BY id', orders.map((o) => o.id));
  res.json(orders.map((o) => ({ id: o.id, customer: customers.find((c) => c.id === o.customer_id).name, items: items.filter((i) => i.order_id === o.id) })));
`);

describe('initial state', () => {
  it('shows the right orders with far too many queries', async () => {
    const { statuses, detail, queries } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'waiting']);
    expect(queries).toEqual([5, 11, 1, 25]);
    expect(detail('count')).toBe('For the 2 orders of 7 May, the server sent 5 queries.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['two queries with JOIN', FIXED],
    ['one query with LEFT JOIN', ONE_LEFT_JOIN],
    ['three queries with a list of ids', lists("ids.map(() => '?').join(', ')")],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices orders that a JOIN removes', async () => {
    const { statuses, detail } = await run(LOSES_ORDERS);
    expect(statuses).toEqual(['fail', 'pass', 'pass', 'waiting']);
    expect(detail('content')).toBe('The page of 7 May does not show order 302, which has no items.');
  });

  it('notices code that solves only one of the two problems', async () => {
    const { statuses, detail } = await run(FIXED.replace(/ {2}const items[\s\S]*$/, `
  res.json(orders.map((order) => ({ ...order, items: db.prepare('SELECT product, quantity FROM items WHERE order_id = ? ORDER BY id').all(order.id) })));
});`));
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'waiting']);
    expect(detail('count')).toBe('For the 5 orders of 8 May, the server sent 6 queries.');
  });

  it('notices code that loads whole tables', async () => {
    const { statuses, detail } = await run(route(`
      const orders = db.prepare('SELECT id, customer_id FROM orders WHERE day = ? ORDER BY id').all(req.query.day);
      const customers = db.prepare('SELECT id, name FROM customers').all();
      const items = db.prepare('SELECT order_id, product, quantity FROM items ORDER BY id').all();
      res.json(orders.map((o) => ({ id: o.id, customer: customers.find((c) => c.id === o.customer_id).name, items: items.filter((i) => i.order_id === o.id) })));`));
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'waiting']);
    expect(detail('rows')).toMatch(/^For 7 May, the database returned \d+ rows\. Orders, customers and items of this day are only \d rows\.$/);
  });

  it('notices another sequence, other days and an error', async () => {
    expect((await run(FIXED.replace('ORDER BY orders.id', 'ORDER BY orders.id DESC'))).detail('content')).toBe('The page of 7 May shows the orders in another sequence.');
    expect((await run(FIXED.replace('WHERE orders.day = ?', 'WHERE orders.day >= ?'))).detail('content')).toBe('The page of 7 May shows orders of another day.');
    expect((await run(FIXED.replace('FROM items', 'FROM item'))).detail('content')).toBe('The page of 7 May ended with an error: no such table: item (orders.js, line 19).');
  });
});
