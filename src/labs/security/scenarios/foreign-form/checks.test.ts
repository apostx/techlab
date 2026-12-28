import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { createRequests, SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';
import { FETCH_SITE, FIXED, STARTS_WITH } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  return summarize(checkSolution(readSteps(VISIBLE_DATA, visible!.answers), second!));
}

const PASS = Array(5).fill('pass');

describe('requests', () => {
  it('have the headers that a browser adds', () => {
    expect(createRequests(VISIBLE_DATA).map(({ headers }) => [headers!.Origin, headers!['Sec-Fetch-Site']])).toEqual([
      [undefined, 'same-origin'],
      ['https://parcelfox.example', 'same-origin'],
      ['https://parcelfox.example', 'same-origin'],
      [undefined, 'cross-site'],
      ['https://win-a-phone.example', 'cross-site'],
      ['https://win-a-phone.example', 'cross-site'],
      ['https://parcelfox.example.prizes.example', 'cross-site'],
      ['https://forum.parcelfox.example', 'same-site'],
      ['null', 'cross-site'],
    ]);
    expect(createRequests(SECOND_DATA).map(({ headers }) => headers!['Sec-Fetch-Site'])).toEqual(['same-origin', 'same-site', 'same-site', 'cross-site', 'same-site', 'same-site', 'same-origin', 'cross-site', 'cross-site']);
  });
});

describe('initial state', () => {
  it('lets every site change the account', async () => {
    const { statuses, detail } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'fail', 'waiting']);
    expect(detail('foreign')).toBe('Request 5 came from win-a-phone.example, and it changed the address to 1 Thief Street.');
    expect(detail('special')).toBe('Request 7 came from parcelfox.example.prizes.example, and it changed the address to 2 Thief Street.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['a comparison of the header Origin', FIXED],
    ['the header Sec-Fetch-Site', FETCH_SITE],
    ['a check in each route', START_JS.replaceAll(/app\.post\('\/(\w+)', \(req, res\) => \{/g, "$&\n  if (req.headers.origin !== APP_ORIGIN) return res.status(403).json({ error: 'Not from our app' });")],
    ['a check only if the header is there', FIXED.replace("isChange && ", "isChange && req.get('Origin') && ")],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a comparison of the first characters', async () => {
    const { statuses, detail } = await run(STARTS_WITH);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('special')).toContain('parcelfox.example.prizes.example');
  });

  it('notices a comparison of the last characters, and trust in a neighbour', async () => {
    expect((await run(FIXED.replace("req.get('Origin') !== APP_ORIGIN", "!req.get('Origin').endsWith('parcelfox.example')"))).detail('special')).toContain('forum.parcelfox.example');
    expect((await run(FETCH_SITE.replace("!== 'same-origin'", "=== 'cross-site'"))).detail('special')).toContain('forum.parcelfox.example');
  });

  it('notices a rule that also refuses the parcel list', async () => {
    const { statuses, detail } = await run(FIXED.replace('isChange && ', ''));
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('read')).toBe('The parcel list for parcelfox.example got status 403 in request 1.');
  });

  it('notices that only one of the two forms is protected', async () => {
    const { detail } = await run(FIXED.replace("isChange && ", "isChange && req.path === '/address' && "));
    expect(detail('foreign')).toBe('Request 6 came from win-a-phone.example, and it turned the hold off.');
  });

  it('notices a fixed address and code that refuses everything', async () => {
    expect((await run(FIXED.replaceAll('!== APP_ORIGIN', "!== 'https://parcelfox.example'"))).statuses).toEqual(PASS.with(4, 'fail'));
    expect((await run(FIXED.replace("isChange && req.get('Origin') !== APP_ORIGIN", 'isChange'))).detail('own')).toBe('Request 2 comes from the app itself, but it got status 403.');
  });

  it('notices a request that changes nothing and still gets a good status', async () => {
    expect((await run(FIXED.replace('res.sendStatus(403)', 'res.sendStatus(204)'))).detail('foreign')).toBe('Request 5 from win-a-phone.example must get an error status such as 403, but it got status 204.');
  });
});
