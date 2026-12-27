import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps, total } from './checks';
import { SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';
import { FIXED, NO_ROLLBACK } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { steps, totals: steps.map(({ after }) => total(after) / 100), ...summarize(checkSolution(steps, second!)) };
}

const PASS = Array(5).fill('pass');
const WORK = START_JS.slice(START_JS.indexOf('  take.run('), START_JS.indexOf('  res.send'));
const withWork = (work: string) => START_JS.replace(WORK, work);

describe('initial state', () => {
  it('loses money when a later statement fails', async () => {
    const { totals, statuses, detail, steps } = await run(START_JS);
    expect(totals).toEqual([1580, 1530, 1530, 1460, 1435, 1435]);
    expect(steps.map(({ answer }) => answer.status)).toEqual([201, 500, 500, 500, null, 201]);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'fail', 'waiting']);
    expect(detail('refused')).toBe('Transfer 2 failed, but €50.00 disappeared.');
    expect(detail('power')).toBe('The server lost its power during transfer 5. After the restart, €25.00 disappeared.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['BEGIN, COMMIT and ROLLBACK', FIXED],
    ['the function transaction()', withWork(`  db.transaction(() => {\n${WORK}  })();\n`)],
    ['its own status for a refusal', FIXED.replace('throw error;', "return res.status(409).json({ error: 'Not possible' });")],
    ['another order of the statements', withWork(`  db.exec('BEGIN IMMEDIATE');\n  try {\n${WORK.split('\n').reverse().join('\n')}\n db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); return res.sendStatus(400); }\n`)],
  ])('accepts %s', async (_name, code) => {
    const { totals, statuses } = await run(code);
    expect(totals).toEqual(Array(6).fill(1580));
    expect(statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a transaction that stays open after an error', async () => {
    const { statuses, detail, steps } = await run(NO_ROLLBACK);
    expect(statuses).toEqual(['fail', 'fail', 'pass', 'fail', 'waiting']);
    expect(detail('power')).toContain('could not be tested');
    expect(detail('valid')).toContain('Transfer 5 is valid, but no money moved. The server reported: cannot start a transaction within a transaction');
    expect(steps[1]!.answer.openTransaction).toBe(true);
  });

  it('notices checks before the change, which a power cut does not care about', async () => {
    const { statuses, detail } = await run(withWork(`  const get = db.prepare('SELECT * FROM accounts WHERE id = ?');
  const [from, to] = [get.get(sender), get.get(receiver)];
  if (!from || !to || amount <= 0 || from.balance < amount || (to.maximum !== null && to.balance + amount > to.maximum)) return res.sendStatus(409);
${WORK}`));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('power')).toContain('€25.00 disappeared');
  });

  it('notices money that is given back without need', async () => {
    const { statuses, detail } = await run(withWork(`  try {\n${WORK}  } catch (error) { give.run(amount, sender); throw error; }\n`));
    expect(statuses[1]).toBe('fail');
    expect(detail('refused')).toBe('Transfer 3 failed, but €900.00 came out of nowhere.');
  });

  it('notices a commit after an error, and a hidden error', async () => {
    const finallyCommit = await run(withWork(`  db.exec('BEGIN');\n  try {\n${WORK}  } finally { db.exec('COMMIT'); }\n`));
    expect(finallyCommit.detail('refused')).toBe('Transfer 2 failed, but €50.00 disappeared.');
    const hidden = await run(FIXED.replace('    throw error;\n', ''));
    expect(hidden.statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(hidden.detail('status')).toBe('The server answered transfer 2 with status 201, as if it had worked.');
  });

  it('notices a history outside the transaction and an answer that comes too early', async () => {
    const outside = await run(FIXED.replace('    note.run(sender, receiver, amount);\n', '').replace('  res.sendStatus', '  note.run(sender, receiver, amount);\n  res.sendStatus'));
    expect(outside.detail('refused')).toContain('Transfer 4 failed, but €70.00 disappeared.');
    const early = await run(FIXED.replace('  res.sendStatus(201);\n', '').replace("  db.exec('BEGIN');", "  res.sendStatus(201);\n  db.exec('BEGIN');"));
    expect(early.detail('power')).toContain('confirmed transfer 5 before it was saved');
  });

  it('reports a table that is gone', async () => {
    await expect(run(withWork("  db.exec('DROP TABLE transfers');\n"))).rejects.toThrow('This page cannot read the transfers any more.');
  });
});
