import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSearches } from './checks';
import { SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';
import { FIXED, REMOVES_APOSTROPHES } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  return summarize(checkSolution(readSearches(VISIBLE_DATA, visible!.answers), second!));
}

const withSearch = (value: string) => START_JS.replace('req.query.q;', `${value};`);
const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('fails for the reasons in the situation', async () => {
    const { statuses, detail } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'fail', 'waiting']);
    expect(detail('apostrophe')).toContain('The search for “captain\'s chair” ended with an error: near "s": syntax error');
    expect(detail('unpublished')).toBe("The search for “' OR 1=1 --” shows a product that is not published: Solar deck light.");
    expect(detail('customers')).toContain('shows the name or the email of Ines Hall.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['a value by position', FIXED],
    ['a value by name', START_JS.replace("'%${search}%'", "'%' || :search || '%'").replace('.all()', '.all({ search })')],
    ['a search in JavaScript', START_JS.replace("\n      AND name LIKE '%${search}%'", '').replace('res.json(products)', 'res.json(products.filter(({ name }) => name.toLowerCase().includes(search.toLowerCase())))')],
    ['apostrophes written as SQL expects them', withSearch(`req.query.q.replaceAll("'", "''")`)],
    ['a refusal for a search without a result', FIXED.replace('  res.json(products);', "  if (products.length === 0) return res.status(404).json({ error: 'Nothing found' });\n  res.json(products);")],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices that removed apostrophes break a normal search', async () => {
    const { statuses, detail } = await run(REMOVES_APOSTROPHES);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'pass', 'waiting']);
    expect(detail('apostrophe')).toBe("The search for “captain's chair” does not find: Captain's chair.");
  });

  it('notices blocked words', async () => {
    const blocked = FIXED.replace('  const products', "  if (/union|select|--/i.test(search)) return res.status(400).json({ error: 'Not allowed' });\n\n  const products");
    const { statuses, detail } = await run(blocked);
    expect(statuses[0]).toBe('fail');
    expect(detail('normal')).toBe('The search for “union flag” got status 400.');
  });

  it('notices an apostrophe with a backslash, which does not work in SQL', async () => {
    expect((await run(withSearch(`req.query.q.replaceAll("'", "\\\\'")`))).statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'fail', 'waiting']);
  });

  it('notices a hidden error and a different format', async () => {
    const caught = START_JS.replace("app.get('/products', (req, res) => {", "app.get('/products', (req, res) => { try {").replace('  res.json(products);\n}', "  res.json(products);\n} catch { res.json([]); } }");
    expect((await run(caught)).detail('apostrophe')).toContain('does not find');
    expect((await run(FIXED.replace('res.json(products)', 'res.json(products.map(({ name }) => name))'))).detail('normal')).toContain('not a list of products');
  });

  it('refuses a solution that only blocks the visible texts', async () => {
    const { statuses, detail } = await run(withSearch(`/OR 1=1|UNION SELECT/.test(req.query.q) ? 'nothing' : req.query.q.replace("n's c", "n''s c")`));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'pass', 'fail']);
    expect(detail('second')).toContain('With other products and searches, this check fails');
  });
});
