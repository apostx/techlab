import variant from '@jitl/quickjs-wasmfile-release-sync';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { runConcurrent } from '../../engine/concurrent';
import { checkSolution, readRun } from './checks';
import { createJob, SECOND_RUNS, START_JS, VISIBLE_RUNS } from './data';
import { FIXED, NO_CONDITION } from './solutions';

async function run(code: string) {
  const engines = { createEngine: () => newQuickJSWASMModuleFromVariant(variant), sqlite: await initSqlJs() };
  const visible = await runConcurrent(engines, createJob(code, VISIBLE_RUNS));
  if (!visible.ok) throw new Error(visible.error);
  const runs = visible.cases.map(([result], i) => readRun(VISIBLE_RUNS[i]!, result!, `Run ${i + 1}`));
  return { left: runs.map(({ products }) => products[0]!.after), ...summarize(checkSolution(runs, await runConcurrent(engines, createJob(code, SECOND_RUNS)))) };
}

const PASS = Array(5).fill('pass');

const body = (code: string) => START_JS.replace(START_JS.slice(START_JS.indexOf('  const { stock }'), START_JS.lastIndexOf('});')), code);
const INSERT = 'await db.run(`INSERT INTO orders (product_id, customer, quantity) VALUES (?, ?, ?)`, product, customer, quantity);';

/** The code of the start in a transaction. */
const withTransaction = (begin: string) => body(`
  await db.exec('${begin}');
  try {
    const { stock } = await db.get('SELECT stock FROM products WHERE id = ?', product);
    if (stock < quantity) {
      await db.exec('ROLLBACK');
      return res.sendStatus(409);
    }
    await db.run('UPDATE products SET stock = ? WHERE id = ?', stock - quantity, product);
    ${INSERT}
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
  res.sendStatus(201);
`);

/** Changes the stock only if it is still the number that the code has read. */
const compareAndSet = (otherwise: string) => body(`
  while (true) {
    const { stock } = await db.get('SELECT stock FROM products WHERE id = ?', product);
    if (stock < quantity) return res.sendStatus(409);
    const { changes } = await db.run('UPDATE products SET stock = ? WHERE id = ? AND stock = ?', stock - quantity, product, stock);
    if (changes === 1) break;
    ${otherwise}
  }
  ${INSERT}
  res.sendStatus(201);
`);

describe('initial state', () => {
  it('is right only for one order after the other', async () => {
    const { left, statuses, detail } = await run(START_JS);
    expect(left).toEqual([2, 3, 0, 4, 0]);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'waiting']);
    expect(detail('oversold')).toBe('Run 3: The shop had 1 bowl and sold 2.');
    expect(detail('stock')).toBe('Run 2: The shop had 5 bowls and sold 3, but the table says that 3 are left.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['a condition in UPDATE', FIXED],
    ['a condition and RETURNING', body(`
  const row = await db.get('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ? RETURNING stock', quantity, product, quantity);
  if (!row) return res.sendStatus(409);
  ${INSERT}
  res.sendStatus(201);`)],
    ['BEGIN IMMEDIATE', withTransaction('BEGIN IMMEDIATE')],
    ['a comparison with the old value and another try', compareAndSet('')],
  ])('accepts %s', async (_name, code) => {
    const { left, statuses } = await run(code);
    expect(left).toEqual([2, 2, 0, 2, 0]);
    expect(statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a decision with an old number', async () => {
    const { left, statuses, detail } = await run(NO_CONDITION);
    expect(left).toEqual([2, 2, -1, 2, -1]);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('oversold')).toBe('Run 3: The shop had 1 bowl and sold 2.');
  });

  it('notices a normal transaction, in which SQLite refuses one of the orders', async () => {
    const { statuses, detail } = await run(withTransaction('BEGIN'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('refused')).toMatch(/^Run 4: \w+ got status 500, although there were enough bowls\. The server reported: database is locked/);
  });

  it('notices a comparison without another try', async () => {
    const { statuses, detail } = await run(compareAndSet('return res.sendStatus(409);'));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('refused')).toBe('Run 2: Ana got status 409, although there were enough bowls.');
  });

  it('notices a lock in the memory of one server', async () => {
    const lock = START_JS.replace("app.post('/orders', async (req, res) => {", 'let queue = Promise.resolve();\nconst handle = async (req, res) => {').replace(/\}\);\n$/, "};\napp.post('/orders', (req, res) => (queue = queue.then(() => handle(req, res))));\n");
    expect((await run(lock)).statuses).toEqual(['pass', 'fail', 'fail', 'pass', 'waiting']);
  });

  it('notices a second look at the stock, which only makes the gap smaller', async () => {
    const twice = START_JS.replace('  await db.run(\n', "  const again = await db.get('SELECT stock FROM products WHERE id = ?', product);\n  if (again.stock !== stock) return res.sendStatus(409);\n\n  await db.run(\n");
    const { statuses } = await run(twice);
    expect(statuses.slice(0, 4)).toContain('fail');
  });

  it('notices a confirmation without a saved order, and a missing await', async () => {
    expect((await run(FIXED.replace(/ {2}await db\.run\(`\n {4}INSERT[\s\S]*?quantity\);\n/, ''))).detail('answers')).toBe('Run 1: Ana got status 201, but the order is not saved.');
    expect((await run(START_JS.replace('await db.get', 'db.get'))).statuses).toContain('fail');
  });
});
