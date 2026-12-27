import variant from '@jitl/quickjs-wasmfile-release-sync';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { fillIn } from '../../../platform/sql';
import { runConcurrent, STOPPED, type ConcurrentCase, type TimelineEvent } from './concurrent';

/** Runs the body of a handler on two servers. The first request has { n: 1 }, the second one { n: 2 }. */
async function run(handler: string, schedule: ConcurrentCase['schedule'], timeLimitMs?: number) {
  const outcome = await runConcurrent({ createEngine: () => newQuickJSWASMModuleFromVariant(variant), sqlite: await initSqlJs() }, {
    files: { 'routes.js': `import { app } from './app.js';\nimport { db } from './db.js';\nlet seen = 0;\napp.post('/', async (req, res) => {\n  const { n } = req.body;\n${handler}\n});` },
    entry: 'routes.js',
    inspect: { t: 'SELECT value FROM t ORDER BY id' },
    cases: [{
      database: 'CREATE TABLE t (id INTEGER PRIMARY KEY, value INTEGER); INSERT INTO t (value) VALUES (10);',
      requests: [1, 2].map((n) => ({ method: 'POST', path: '/', cookies: {}, body: { n } })) as ConcurrentCase['requests'],
      schedule,
    }],
  }, timeLimitMs);
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.cases[0]!.map(({ timeline, answers, state }) => ({
    log: timeline.map(describeEvent),
    bodies: answers.map(({ status, body, error }) => error ?? (status === 200 ? body : status)),
    values: state.t!.map(({ value }) => value),
  }));
}

function describeEvent(event: TimelineEvent): string {
  const who = 'AB'[event.server];
  if (event.type === 'answer') return `${who} ${event.status}`;
  const text = fillIn(event.sql, event.values).trim();
  return event.type === 'wait' ? `${who} waits: ${text}` : `${who} ${text}${event.error ? `: ${event.error}` : ''}`;
}

const READ_THEN_WRITE = `
  const { value } = await db.get('SELECT value FROM t');
  await db.run('UPDATE t SET value = ?', value + n);
  res.json(value);`;

const inTransaction = (begin: string) => `
  await db.exec('${begin}');
  ${READ_THEN_WRITE.replace('res.json(value);', "await db.exec('COMMIT');\n  res.json(value);")}`;

describe('runConcurrent', () => {
  it('runs the statements in the order of the schedule', async () => {
    const [oneByOne] = await run(READ_THEN_WRITE, []);
    expect(oneByOne).toEqual({ log: ['A SELECT value FROM t', 'A UPDATE t SET value = 11', 'A 200', 'B SELECT value FROM t', 'B UPDATE t SET value = 13', 'B 200'], bodies: ['10', '11'], values: [13] });
    const [inTurns] = await run(READ_THEN_WRITE, [1, 1, 1, 1]);
    expect(inTurns!.log).toEqual(['A SELECT value FROM t', 'B SELECT value FROM t', 'A UPDATE t SET value = 11', 'A 200', 'B UPDATE t SET value = 12', 'B 200']);
    expect(inTurns!.values).toEqual([12]);
  });

  it('tries all interruptions', async () => {
    const runs = await run(READ_THEN_WRITE, 'all');
    expect(runs).toHaveLength(5);
    expect(new Set(runs.map(({ values }) => values[0]))).toEqual(new Set([11, 12, 13]));
  });

  it('lets the second server wait for BEGIN IMMEDIATE', async () => {
    const [result] = await run(inTransaction('BEGIN IMMEDIATE'), [2, 9]);
    expect(result!.log).toEqual([
      'A BEGIN IMMEDIATE', 'A SELECT value FROM t', 'B waits: BEGIN IMMEDIATE', 'A UPDATE t SET value = 11', 'A COMMIT', 'A 200',
      'B BEGIN IMMEDIATE', 'B SELECT value FROM t', 'B UPDATE t SET value = 13', 'B COMMIT', 'B 200',
    ]);
    expect((await run(inTransaction('begin immediate transaction'), 'all')).every(({ values }) => values[0] === 13)).toBe(true);
  });

  it('refuses a write in a transaction that has read old data', async () => {
    const [result] = await run(inTransaction('BEGIN'), [2, 9]);
    expect(result!.log.slice(2, 7)).toEqual(['B BEGIN', 'B SELECT value FROM t', 'B UPDATE t SET value = 12', 'B COMMIT', 'B 200']);
    expect(result!.log.slice(7)).toEqual(['A UPDATE t SET value = 11: database is locked', 'A 500']);
    expect(result).toMatchObject({ bodies: [expect.stringMatching(/^Error: database is locked \(routes\.js, line \d+\)$/), '10'], values: [12] });
  });

  it('hides changes until COMMIT, and removes them when a request ends without it', async () => {
    const reader = `
  if (n === 2) return res.json(await db.all('SELECT value FROM t'));
  await db.exec("BEGIN; INSERT INTO t (value) VALUES (';')");
  res.json(await db.all('SELECT value FROM t'));`;
    const [result] = await run(reader, [2, 1]);
    expect(result).toEqual({
      log: ['A BEGIN', "A INSERT INTO t (value) VALUES (';')", 'B SELECT value FROM t', 'B 200', 'A SELECT value FROM t', 'A 200'],
      bodies: ['[{"value":10},{"value":";"}]', '[{"value":10}]'],
      values: [10],
    });
  });

  it('gives each server its own memory', async () => {
    expect((await run('seen += 1; await null; res.json(seen);', []))[0]!.bodies).toEqual(['1', '1']);
  });

  it('explains mistakes', async () => {
    expect((await run("await db.exec('COMMIT');", []))[0]!.bodies[0]).toMatch(/^Error: cannot commit - no transaction is active \(routes\.js, line 6\)$/);
    expect((await run("db.prepare('SELECT 1');", []))[0]!.bodies[0]).toContain('Use await with db.get()');
    expect((await run("await db.run('SAVEPOINT a');", []))[0]!.bodies[0]).toContain('no savepoints');
    await expect(run("while (true) await db.get('SELECT 1');", [])).rejects.toThrow('more than 100 statements');
    await expect(run('while (true) {}', [], 200)).rejects.toThrow(STOPPED);
    await expect(run("await db.exec('DROP TABLE t'); res.json(1);", [])).rejects.toThrow('This page cannot read the t any more.');
  });
});
