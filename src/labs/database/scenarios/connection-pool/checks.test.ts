import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';
import { FIXED, FORGETS_ERRORS } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { steps, ...summarize(checkSolution(steps, second!)) };
}

const PASS = Array(4).fill('pass');

describe('initial state', () => {
  it('stops answering after two failed requests', async () => {
    const { statuses, detail, steps } = await run(START_JS);
    expect(statuses).toEqual(['fail', 'pass', 'fail', 'waiting']);
    expect(steps.map(({ answer }) => answer.status)).toEqual([201, 404, 201, 500, null, null, null]);
    expect(steps.map(({ holders }) => holders)).toEqual([[], [2], [2], [2, 4], [2, 4], [2, 4], [2, 4]]);
    expect(steps.at(-1)!.waiting).toEqual([5, 6, 7]);
    expect(detail('valid')).toBe('Request 5 from Eva never got an answer.');
    expect(detail('pool')).toBe('Request 2 is over, but its connection is still in use.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['try and finally', FIXED],
    ['queries of the pool', START_JS.replace('  const client = await pool.connect();\n', '').replace('  client.release();\n', '').replaceAll('client.query', 'pool.query')],
    ['a status for each kind of error', FIXED.replace('  } finally {', "  } catch (error) {\n    res.status(409).json({ error: 'The room is taken' });\n  } finally {")],
    ['a release in every way out', FORGETS_ERRORS.replace(/ {2}await client\.query\(\n {4}'INSERT[\s\S]*?\n {2}\);\n/, (insert) => `  try {\n${insert}  } catch (error) {\n    client.release();\n    throw error;\n  }\n`)],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a connection that is lost after an error of the database', async () => {
    const { statuses, detail } = await run(FORGETS_ERRORS);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'waiting']);
    expect(detail('pool')).toBe('Request 4 is over, but its connection is still in use.');
  });

  it('notices a connection that is given back twice', async () => {
    const { statuses, detail } = await run(FIXED.replace('    res.status(201)', '    client.release();\n    res.status(201)'));
    expect(statuses[0]).toBe('fail');
    expect(detail('valid')).toContain('Release called on client which has already been released to the pool.');
  });

  it('notices a server that hides the failure or saves nothing', async () => {
    expect((await run(FIXED.replace("res.status(404).json({ error: 'There is no such room' })", 'res.json({})'))).detail('refused')).toBe('Request 2 failed, but the server answered with status 200.');
    expect((await run(FIXED.replace(/ {4}await client\.query\(\n {6}'INSERT[\s\S]*?\n {4}\);\n/, ''))).detail('valid')).toBe('The server confirmed request 1 from Ada, but did not save the booking.');
  });
});
