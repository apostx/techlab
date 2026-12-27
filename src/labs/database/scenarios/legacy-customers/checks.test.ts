import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { runJob } from '../../engine/run';
import { checkSolution, readResult, reconcile } from './checks';
import { createJob, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';
import { FIXED, KEEPS_FIRST } from './solutions';

async function run(script: string) {
  const SQL = await initSqlJs();
  const result = readResult(VISIBLE_DATA, runJob(SQL, createJob(script, VISIBLE_DATA)));
  if (!result.ok) throw new Error(result.error);
  return { ...result, numbers: reconcile(result), ...summarize(checkSolution(result, runJob(SQL, createJob(script, SECOND_DATA)))) };
}

const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('loses points and records, and creates people twice', async () => {
    const { statuses, detail, numbers } = await run(START_SQL);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'fail', 'waiting']);
    expect(detail('once')).toBe('Records 1 and 3 belong to one person, but became customers 1 and 3.');
    expect(detail('clear')).toBe('Record 6 (Otto Hale) has no usable email address, but it was moved to customer 6.');
    expect(detail('fields')).toBe('Customer 1 (Anna Berg) has the date 2019-03-14 instead of 2017-01-05.');
    expect(detail('points')).toBe('Records 1 and 3 had 120 + 30 points, but customer 1 has 120.');
    expect(numbers).toEqual({ records: { old: 10, moved: 9, rejected: 0, missing: 1 }, points: { old: 470, moved: 355, rejected: 0, missing: 115 } });
  });
});

describe('valid solutions', () => {
  it.each([
    ['groups by the clean address', FIXED],
    ['a view with clean values', `
      CREATE TEMP VIEW clean AS
      SELECT id, name, LOWER(TRIM(email)) AS email, points,
        IIF(INSTR(joined, '.') > 0, SUBSTR(joined, 7) || '-' || SUBSTR(joined, 4, 2) || '-' || SUBSTR(joined, 1, 2), joined) AS joined
      FROM old_customers WHERE INSTR(email, '@') > 0;
      INSERT INTO customers (name, email, joined, points) SELECT MAX(name), email, MIN(joined), SUM(points) FROM clean GROUP BY email;
      INSERT INTO moved SELECT clean.id, customers.id FROM clean JOIN customers USING (email);
      INSERT INTO rejected SELECT id, CASE WHEN email IS NULL THEN 'empty' ELSE 'not an address: ' || email END FROM old_customers WHERE email IS NULL OR email NOT LIKE '%@%';`],
    ['clean values in the old table and ON CONFLICT', `
      UPDATE old_customers SET email = LOWER(TRIM(email));
      UPDATE old_customers SET joined = SUBSTR(joined, 7) || '-' || SUBSTR(joined, 4, 2) || '-' || SUBSTR(joined, 1, 2) WHERE joined LIKE '%.%';
      INSERT INTO customers (name, email, joined, points) SELECT name, email, joined, points FROM old_customers WHERE email LIKE '%@%'
        ON CONFLICT (email) DO UPDATE SET points = points + excluded.points, joined = COALESCE(MIN(joined, excluded.joined), joined, excluded.joined);
      INSERT INTO moved SELECT old.id, c.id FROM old_customers old JOIN customers c ON c.email = old.email;
      INSERT INTO rejected SELECT id, 'no @' FROM old_customers WHERE id NOT IN (SELECT old_id FROM moved);`],
  ])('accepts %s', async (_name, script) => {
    const { statuses, numbers } = await run(script);
    expect(statuses).toEqual(PASS);
    expect(numbers).toEqual({ records: { old: 10, moved: 8, rejected: 2, missing: 0 }, points: { old: 470, moved: 320, rejected: 150, missing: 0 } });
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices that only the first record of a person counts', async () => {
    const { statuses, detail } = await run(KEEPS_FIRST);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'fail', 'waiting']);
    expect(detail('fields')).toBe('Customer 1 (Anna Berg) has the date 2019-03-14 instead of 2017-01-05.');
  });

  it('notices people who only have the same name', async () => {
    const byName = `INSERT OR IGNORE INTO customers (name, email, points) SELECT name, MIN(LOWER(TRIM(email))), SUM(points) FROM old_customers WHERE email LIKE '%@%' GROUP BY name;
      INSERT INTO moved SELECT old.id, c.id FROM old_customers old JOIN customers c ON c.name = old.name;`;
    const { statuses, detail } = await run(byName);
    expect(statuses[0]).toBe('fail');
    expect(detail('separate')).toBe('Records 2 and 5 have different email addresses, but they became one customer.');
  });

  it('notices dates that were compared as text', async () => {
    const { statuses, detail } = await run(FIXED.replace(/MIN\(CASE[\s\S]*?END\)/, 'MIN(joined)'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('fields')).toMatch(/^Customer \d \(Anna Berg\) has the date 05\.01\.2017 instead of 2017-01-05\.$/);
  });

  it('notices missing, wrong and empty reports', async () => {
    const withoutReport = FIXED.slice(0, FIXED.indexOf('INSERT INTO rejected'));
    expect((await run(withoutReport)).detail('clear')).toBe('Record 6 (Otto Hale) is neither in moved nor in rejected.');
    expect((await run(FIXED.replace("'no email address'", "' '"))).detail('clear')).toBe('Record 6 (Otto Hale) was rejected without a reason.');
    expect((await run(`${withoutReport} INSERT INTO rejected SELECT id, 'x' FROM old_customers;`)).detail('clear')).toBe('Record 1 (Anna Berg) is in both tables, moved and rejected.');
    expect((await run("INSERT INTO rejected SELECT id, 'too much work' FROM old_customers;")).detail('clear')).toBe('Record 1 (Anna Berg) has an email address, but it was rejected.');
    expect((await run(`${FIXED} INSERT INTO customers (name, email, points) VALUES ('New', 'new@mail.example', 0);`)).detail('clear')).toBe('No old record belongs to customer 6 (New).');
  });

  it('notices a list of ids that fits only the visible records', async () => {
    const { statuses } = await run(FIXED.replace("WHERE id NOT IN (SELECT old_id FROM moved)", 'WHERE id IN (6, 9)'));
    expect(statuses).toEqual(PASS.with(5, 'fail'));
  });

  it('reports a mistake in the script and a missing table', async () => {
    await expect(run('INSERT INTO customers SELECT 1;')).rejects.toThrow('SQLite: table customers has 5 columns but 1 values were supplied');
    await expect(run('DROP TABLE moved;')).rejects.toThrow('This page cannot read the new tables any more.');
  });
});
