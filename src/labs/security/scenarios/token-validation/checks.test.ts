import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readAttempts } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { createRequests, serverJob } from './job';
import { FIXED, NO_AUDIENCE } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([VISIBLE_DATA, SECOND_DATA].map((data) => serverJob(code, data, createRequests(data))));
  if (!visible!.ok) throw new Error(visible!.error);
  return summarize(checkSolution(readAttempts(VISIBLE_DATA, visible!.answers), second!));
}

const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('fails for the reasons in the situation', async () => {
    const { statuses, detail } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'pass', 'waiting']);
    expect(detail('forged')).toBe('The request “Mara’s token, changed to u8” received the bookings of Nils.');
    expect(detail('expired')).toBe('The request “Nils, signed in last week” received the bookings of Nils.');
    expect(detail('audience')).toBe('The request “Mara’s newsletter token” received the bookings of Mara.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['verify with the audience', FIXED],
    ['verify and an own check of the audience', NO_AUDIENCE.replace('  req.userId', "  if (claims.aud !== SERVICE) return res.sendStatus(401);\n\n  req.userId")],
    ['a more explicit list of algorithms', FIXED.replace('{ audience: SERVICE }', "{ audience: SERVICE, algorithms: ['HS256'] }")],
    ['one try block for everything', FIXED.replace('  let claims;\n\n  try {\n    claims =', '  try {\n    const claims =').replace(/\n {2}req\.userId = claims\.sub;/, '').replace('SERVICE });\n', 'SERVICE });\n    req.userId = claims.sub;\n')],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a missing audience', async () => {
    const { statuses, detail } = await run(NO_AUDIENCE);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('audience')).toContain('Mara’s newsletter token');
  });

  it('notices that own checks of the payload do not replace the signature', async () => {
    const claimsOnly = START_JS.replace('if (!claims)', "if (!claims || claims.aud !== 'bookings' || claims.exp < Date.now() / 1000)");
    expect((await run(claimsOnly)).statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'pass', 'waiting']);
  });

  it('notices an error that nobody handles', async () => {
    const { statuses, detail } = await run(FIXED.replace(/ {2}try \{\n {2}(.*\n) {2}\} catch \{\n.*\n {2}\}\n/, '$1'));
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'fail', 'waiting']);
    expect(detail('expired')).toMatch(/ended with an error and status 500: Error: jwt expired.*needs status 401/);
  });

  it('notices a request that continues without a user, and a wrong status', async () => {
    expect((await run(FIXED.replace("return res.status(401).json({ error: 'Please sign in' });", 'return next();'))).detail('unusable')).toContain('got status 200');
    expect((await run(FIXED.replace('401', '403'))).detail('unusable')).toContain('got status 403. The app needs status 401');
  });

  it('refuses fixed values', async () => {
    const { statuses, detail } = await run(FIXED.replace('audience: SERVICE', "audience: 'bookings'"));
    expect(statuses).toEqual(PASS.with(5, 'fail'));
    expect(detail('second')).toContain('The token of the request “Olga, signed in just now” is valid, but the server sent status 401.');
  });
});
