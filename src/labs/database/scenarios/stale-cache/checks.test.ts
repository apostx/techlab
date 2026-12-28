import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';
import { FIXED, FORGETS_LIST } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { sources: steps.map(({ source }) => source), ...summarize(checkSolution(steps, VISIBLE_DATA, second!)) };
}

const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('shows old prices on the page and in the list', async () => {
    const { statuses, detail, sources } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'pass', 'waiting']);
    expect(sources).toEqual(['database', 'database', 'database', 'cache', null, null, null, 'cache', 'cache', 'database']);
    expect(detail('product')).toBe('At 10:04, the page of product 1 shows €12.00 for Earl Grey. The price is €14.50.');
    expect(detail('list')).toBe('At 10:04, the list shows €12.00 for Earl Grey. The price is €14.50.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['deleting both entries', FIXED],
    ['writing the new product and deleting the list', START_JS.replace('  res.sendStatus(204);', "  const product = db.prepare('SELECT id, name, price FROM products WHERE id = ?').get(req.params.id);\n  await cache.set(`product:${product.id}`, product, TEN_MINUTES);\n  await cache.delete('products');\n  res.sendStatus(204);")],
    ['deleting before and after the change', FIXED.replace("async (req, res) => {\n  const { changes }", "async (req, res) => {\n  await cache.delete('products');\n  const { changes }")],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices the forgotten list', async () => {
    const { statuses, detail } = await run(FORGETS_LIST);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('list')).toContain('the list shows €12.00 for Earl Grey');
  });

  it('notices a server that no longer uses the cache', async () => {
    const { statuses, detail } = await run(START_JS.replaceAll('if (cached)', 'if (false)'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('cached')).toBe('Request 4 at 10:02 went to the database, although nothing on this page had changed.');
  });

  it('notices a shorter time, no end at all and too many deleted entries', async () => {
    expect((await run(START_JS.replace('TEN_MINUTES = 600', 'TEN_MINUTES = 5'))).statuses[3]).toBe('fail');
    expect((await run(FIXED.replace('product, TEN_MINUTES', 'product'))).statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'fail', 'waiting']);
    expect((await run(FIXED.replace("'products');\n  res", "'products', 'product:2');\n  res"))).detail('cached')).toBe('Request 8 at 10:05 went to the database, although nothing on this page had changed.');
  });

  it('notices a key that fits only the visible product', async () => {
    const { statuses, detail } = await run(FIXED.replace('`product:${req.params.id}`, ', "'product:1', "));
    expect(statuses).toEqual(PASS.with(5, 'fail'));
    expect(detail('second')).toContain('the page of product 4 shows €7.00 for Assam');
  });
});
