import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';
import { FIXED, LOCKS_WRONG_ONLY } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { status: steps.map(({ answer }) => answer.status), ...summarize(checkSolution(steps, second!)) };
}

const PASS = Array(5).fill('pass');

/** Counts in the memory of the server and not in the database. "key" says what it counts. */
const inMemory = (key: string) => START_JS
  .replace("app.post('/login'", 'const failures = new Map();\n\napp.post(\'/login\'')
  .replace('  const user = db', `  const key = ${key};
  const entry = failures.get(key) ?? { count: 0, end: 0 };
  if (entry.end > Date.now()) return res.sendStatus(429);
  const user = db`)
  .replace('    return res.status(401)', `    const count = entry.count + 1;
    failures.set(key, count === MAX_ATTEMPTS ? { count: 0, end: Date.now() + LOCK_TIME } : { count, end: 0 });
    return res.status(401)`)
  .replace('  res.json({ name', '  failures.delete(key);\n  res.json({ name');

describe('initial state', () => {
  it('lets the attacker guess until the password is right', async () => {
    const { statuses, detail, status } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(status).toEqual([401, 200, 401, 401, 401, 200, 401, 401, 200, 401, 200]);
    expect(detail('locked')).toBe('Attempt 6 at 09:11 opened the account. There were 3 wrong passwords for Nils just before.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['the new columns of the table', FIXED],
    ['a Map in the memory of the server', inMemory('email')],
    ['status 429 for the third wrong password', FIXED.replace('    return res.status(401)', '    if (user && user.failed_attempts + 1 >= MAX_ATTEMPTS) return res.sendStatus(429);\n    return res.status(401)')],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a lock that the right password opens', async () => {
    const { statuses, detail } = await run(LOCKS_WRONG_ONLY);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('locked')).toContain('Attempt 6 at 09:11 opened the account.');
  });

  it('notices a count per computer', async () => {
    const { detail } = await run(inMemory('req.ip'));
    expect(detail('locked')).toContain('Attempt 6 at 09:11 opened the account.');
  });

  it('notices one count for everybody', async () => {
    const { statuses } = await run(inMemory("'all'"));
    expect(statuses[1]).toBe('fail');
  });

  it('notices a success that does not reset the count', async () => {
    const { statuses, detail } = await run(FIXED.replace(/ {2}db\.prepare\(`\n {4}UPDATE users SET failed_attempts = 0[\s\S]*?run\(user\.id\);\n/, ''));
    expect(statuses).toEqual(['fail', 'pass', 'pass', 'pass', 'waiting']);
    expect(detail('right')).toBe('Mara used the right password in attempt 9 at 09:14, but got status 429.');
  });

  it('notices a lock that never ends or ends too early', async () => {
    expect((await run(FIXED.replace('user.locked_until > Date.now()', 'user.locked_until'))).detail('again')).toBe('Nils used the right password in attempt 11 at 09:28, but got status 429.');
    const { detail } = await run(FIXED.replace('15 * 60', '10 * 60'));
    expect(detail('second')).toContain('Attempt 13 at 10:43 opened the account.');
  });

  it('notices that one mistake after the lock closes the account again', async () => {
    const { detail } = await run(FIXED.replace('isLast ? 0 : attempts', 'attempts'));
    expect(detail('second')).toContain('The password in attempt 10 at 10:30 is wrong. The answer was status 429.');
  });
});
