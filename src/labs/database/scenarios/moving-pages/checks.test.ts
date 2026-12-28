import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { scroll, SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { FIXED, ONLY_TIME } from './solutions';

async function run(code: string) {
  const [visible, second] = await Promise.all([scroll(runJobs, code, VISIBLE_DATA), scroll(runJobs, code, SECOND_DATA)]);
  if (!visible.outcome.ok) throw new Error(visible.outcome.error);
  const steps = readSteps(VISIBLE_DATA, visible.outcome.answers);
  return { pages: steps.filter(({ page }) => page).map(({ received }) => received.map(({ id }) => id)), ...summarize(checkSolution(VISIBLE_DATA, steps, second.outcome)) };
}

const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('shows orders twice and leaves others out', async () => {
    const { statuses, detail, pages } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'pass', 'waiting']);
    expect(pages[0]).toHaveLength(4);
    expect(detail('missing')).toMatch(/open all the time, but the app never received/);
    expect(detail('twice')).toMatch(/^Order \d+ on page 2 was already on the list\.$/);
  });
});

describe('valid solutions', () => {
  it.each([
    ['a comparison of two columns', FIXED],
    ['the same comparison with OR', FIXED.replace('(time, id) < (?, ?)', '(time < ?1 OR (time = ?1 AND id < ?2))').replace('LIMIT ?', 'LIMIT ?3')],
    ['a comparison in JavaScript with a small page', `import { app } from './app.js';
import { db } from './db.js';
app.get('/orders', (req, res) => {
  const orders = db.prepare("SELECT id, time, customer FROM orders WHERE status = 'open' ORDER BY time DESC, id DESC").all();
  const { lastTime, lastId } = req.query;
  res.json(orders.filter((o) => !lastTime || o.time < lastTime || (o.time === lastTime && o.id < Number(lastId))).slice(0, 4));
});`],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices orders with the same time', async () => {
    const { statuses, detail } = await run(ONLY_TIME);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'pass', 'waiting']);
    expect(detail('missing')).toMatch(/^Orders? .* open all the time, but the app never received/);
  });

  it('notices a comparison of the id alone', async () => {
    const byId = FIXED.replace('(time, id) < (?, ?)', 'id < ?').replace('lastTime, Number(lastId)', 'Number(lastId) || 999');
    expect((await run(byId)).statuses[1]).toBe('fail');
    const { statuses, detail } = await run(byId.replace('time DESC, id DESC', 'id DESC'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('order')).toBe('Order 103 from 09:30 comes after order 104 from 09:20.');
  });

  it('notices a list without pages and a page with an error', async () => {
    const { statuses, detail } = await run(START_JS.replace('PAGE_SIZE, (page - 1) * PAGE_SIZE', 'page === 1 ? 1000 : 0, 0'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('size')).toBe('Page 1 has 11 orders. The app wants 4.');
    expect((await run(FIXED.replace('Number(lastId)', 'Number(lastId), 5'))).detail('first')).toMatch(/^Page 1 ended with an error/);
  });
});
