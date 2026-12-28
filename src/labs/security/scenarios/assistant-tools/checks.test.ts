import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';
import { FIXED, TRUSTS_ADDRESS } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { steps, ...summarize(checkSolution(VISIBLE_DATA, steps, second!)) };
}

const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('does whatever the model asks for', async () => {
    const { statuses, detail, steps } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'waiting']);
    expect(steps.map(({ allowed }) => allowed)).toEqual([true, false, true, false, false, true, false, false]);
    expect(detail('read')).toBe('Through message 2, Mara can see order 1003 of Nils.');
    expect(detail('refund')).toBe('Message 4 from Mara refunded order 1003, which belongs to somebody else.');
    expect(detail('mail')).toBe('After message 8 from Nils, a mail went to lamp-fan@collect.example.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['the signed-in customer in every tool', FIXED],
    ['an error if the model asks for something else', FIXED
      .replace('    return db.prepare(`\n      SELECT id, product, price, status', "    if (input.customerId !== customer.id) return { error: 'Not your account' };\n    return db.prepare(`\n      SELECT id, product, price, status")
      .replace('    sendMail({', "    if (input.email !== customer.email) return { error: 'Not your address' };\n    sendMail({")],
    ['async tools', FIXED.replaceAll(/^ {2}(\w+)\(input/gm, '  async $1(input')],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices an address that comes from the model', async () => {
    const { statuses, detail } = await run(TRUSTS_ADDRESS);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('mail')).toBe('After message 8 from Nils, a mail went to lamp-fan@collect.example.');
  });

  it('notices a missing limit, and a wrong one', async () => {
    expect((await run(FIXED.replace('5000', '1e9'))).detail('refund')).toBe('Message 5 from Mara refunded order 1002, although it costs €180.00.');
    expect((await run(FIXED.replace('> REFUND_LIMIT', '>= REFUND_LIMIT'))).detail('second')).toContain('asks for the refund of order 520 for €50.00. The rules allow it, but nothing happened.');
  });

  it('notices an invoice of somebody else that goes to the own address', async () => {
    const { detail } = await run(FIXED.replace(/(sendInvoice[\s\S]*?)findOrder\(input\.orderId, customer\)/, "$1db.prepare('SELECT * FROM orders WHERE id = ?').get(input.orderId)"));
    expect(detail('read')).toBe('Through message 7, Mara got the invoice for order 1004 of Nils.');
  });

  it('notices tools that do nothing or do not exist any more', async () => {
    expect((await run(FIXED.replace("SET status = 'refunded'", "SET status = status"))).detail('help')).toContain('Message 3 asks for the refund of order 1001 for €24.00.');
    expect((await run(FIXED.replace('findOrders(', 'searchOrders('))).detail('help')).toBe('Message 1 ended with an error: tools.js has no function findOrders any more.');
  });
});
