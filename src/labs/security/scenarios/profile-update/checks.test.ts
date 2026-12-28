import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';
import { FIXED, REMOVES_KNOWN } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { changed: steps.map(({ changed }) => changed.map(({ column }) => column).join()), ...summarize(checkSolution(steps, second!)) };
}

const PASS = Array(5).fill('pass');
const route = (body: string) => `import { app } from './app.js';\nimport { requireUser } from './auth.js';\nimport { db } from './db.js';\napp.patch('/profile', requireUser, (req, res) => {${body}});`;

describe('initial state', () => {
  it('saves every field that a request contains', async () => {
    const { statuses, detail, changed } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'waiting']);
    expect(changed).toEqual(['phone', 'name,city', 'phone', 'city,role', 'credit', 'company_id', 'role', 'city,role', '']);
    expect(detail('rights')).toBe('Request 4 changed the role of Nils from member to admin.');
    expect(detail('company')).toBe('Request 6 changed the company of Nils from 1 to 2.');
    expect(detail('answers')).toContain('no such column: nickname');
  });
});

describe('valid solutions', () => {
  it.each([
    ['a list of allowed fields', FIXED],
    ['a refusal of the whole request', START_JS.replace('fields.length === 0', "fields.length === 0 || fields.some((field) => !['name', 'phone', 'city'].includes(field))")],
    ['a fixed statement with the old values', route(`
      const old = db.prepare('SELECT name, phone, city FROM users WHERE id = ?').get(req.user.id);
      const { name = old.name, phone = old.phone, city = old.city } = req.body;
      db.prepare('UPDATE users SET name = ?, phone = ?, city = ? WHERE id = ?').run(name, phone, city, req.user.id);
      res.sendStatus(204);`)],
    ['COALESCE for missing fields', route(`
      const { name = null, phone = null, city = null } = req.body;
      db.prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone), city = COALESCE(?, city) WHERE id = ?').run(name, phone, city, req.user.id);
      res.sendStatus(204);`)],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a list of forbidden fields', async () => {
    const { statuses, detail } = await run(REMOVES_KNOWN);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'fail', 'waiting']);
    expect(detail('rights')).toBe('Request 7 changed the role of Paul from member to admin.');
  });

  it('notices a missing test for an empty list of changes', async () => {
    const { statuses, detail } = await run(FIXED.replace('  if (fields.length === 0) return res.sendStatus(400);\n', ''));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('answers')).toMatch(/^Request 5 ended with status 500/);
  });

  it('notices code that ignores empty texts, forgets a field or changes everybody', async () => {
    expect((await run(FIXED.replace('ALLOWED.includes(field)', 'ALLOWED.includes(field) && req.body[field]'))).detail('own')).toBe('Request 3 from Odile has only allowed fields, but got status 400.');
    expect((await run(FIXED.replace(", 'city']", ']'))).detail('own')).toBe('Request 2 did not change the city of Nils.');
    expect((await run(FIXED.replace(' WHERE id = ?\n  `).run(...values, req.user.id)', '\n  `).run(...values)'))).detail('own')).toBe('Request 1 also changed the phone of Nils.');
  });

  it('notices a user who takes the id of nobody', async () => {
    const { detail } = await run(START_JS.replace('Object.keys(req.body);', "Object.keys(req.body).filter((f) => ['name', 'phone', 'city', 'id'].includes(f));"));
    expect(detail('second')).toContain('this check fails: Nobody can move to another company or account. Request 8 changed the id of Quinn from 12 to 40.');
  });
});
