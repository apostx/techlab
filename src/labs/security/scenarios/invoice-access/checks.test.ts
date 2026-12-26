import variant from '@jitl/quickjs-wasmfile-release-sync';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import { describe, expect, it } from 'vitest';
import { runServer } from '../../engine/run';
import { checkSolution } from './checks';
import { SECOND_DATA, SECOND_REQUESTS, serverJob, START_JS, VISIBLE_DATA, VISIBLE_REQUESTS } from './data';

const createEngine = () => newQuickJSWASMModuleFromVariant(variant);

async function run(code: string) {
  const visible = await runServer(createEngine, serverJob(code, VISIBLE_DATA, VISIBLE_REQUESTS));
  if (!visible.ok) throw new Error(visible.error);
  const checks = checkSolution(visible.answers, await runServer(createEngine, serverJob(code, SECOND_DATA, SECOND_REQUESTS)));
  return { statuses: checks.map((check) => check.status), detail: (id: string) => checks.find((check) => check.id === id)!.detail };
}

/** Adds code between the check for a missing invoice and the answer. */
const beforeAnswer = (code: string) => START_JS.replace('  res.json(invoice);', `  ${code}\n  res.json(invoice);`);
const replaceHandler = (code: string) => START_JS.replace(/app\.get[^]*$/, code);

const ALLOWED = "req.user.role === 'finance' || req.user.customerId === invoice.customerId";
const PASS = Array(6).fill('pass');

describe('initial state', () => {
  it('fails for the reason in the situation: Ada receives an invoice of Birch & Sons', async () => {
    const { statuses, detail } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('foreign')).toBe('Ada Lind received invoice 5013, which belongs to Birch & Sons.');
    expect(detail('others')).toBe('Emil Roth received invoice 5012, which belongs to Northlight.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['a condition with status 403', beforeAnswer(`if (!(${ALLOWED})) return res.status(403).json({ error: 'No access' });`)],
    ['status 404, which hides that the invoice exists', beforeAnswer(`if (!(${ALLOWED})) return res.status(404).json({ error: 'Invoice not found' });`)],
    ['the rule in the query', replaceHandler(`app.get('/invoices/:id', requireSignIn, (req, res) => {
      const { role, customerId } = req.user;
      const id = Number(req.params.id);
      const invoice = db.invoices.findOne(role === 'finance' ? { id } : { id, customerId });
      if (!invoice) return res.sendStatus(404);
      res.json(invoice);
    });`)],
    ['middleware', replaceHandler(`function requireAccess(req, res, next) {
      req.invoice = db.invoices.findOne({ id: Number(req.params.id) });
      const { user, invoice } = req;
      if (!invoice || !(${ALLOWED.replaceAll('req.user', 'user')})) return res.sendStatus(403);
      next();
    }
    app.get('/invoices/:id', requireSignIn, requireAccess, (req, res) => res.json(req.invoice));`)],
    ['a list of the own invoices', replaceHandler(`app.get('/invoices/:id', requireSignIn, async (req, res) => {
      const own = req.user.role === 'finance' ? await db.invoices.findMany() : await db.invoices.findMany({ customerId: req.user.customerId });
      const invoice = own.find(({ id }) => String(id) === req.params.id);
      return invoice ? res.json(invoice) : res.status(404).end();
    });`)],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices when finance staff lose access', async () => {
    const { statuses, detail } = await run(beforeAnswer('if (req.user.customerId !== invoice.customerId) return res.sendStatus(403);'));
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('finance')).toBe('Dara Quinn works in finance, but got status 403 for invoice 5013.');
  });

  it('notices when only the person who ordered has access', async () => {
    const { statuses, detail } = await run(beforeAnswer("if (req.user.role !== 'finance' && req.user.id !== invoice.orderedBy) return res.sendStatus(403);"));
    expect(statuses).toEqual(['fail', 'pass', 'pass', 'pass', 'pass', 'waiting']);
    expect(detail('own')).toBe('Ben Moss works for Northlight, which owns invoice 5012, but got status 403.');
  });

  it('notices when the rule forgets other roles', async () => {
    const { statuses, detail } = await run(beforeAnswer("if (req.user.role === 'customer' && req.user.customerId !== invoice.customerId) return res.sendStatus(403);"));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'pass', 'waiting']);
    expect(detail('others')).toContain('Emil Roth received invoice 5012');
  });

  it('notices an invoice in the body of a refusal', async () => {
    const { detail } = await run(beforeAnswer(`if (!(${ALLOWED})) return res.status(403).json(invoice);`));
    expect(detail('foreign')).toBe('Ada Lind got status 403 for invoice 5013, but the body still contains data of this invoice.');
  });

  it('explains status 401 for a signed-in user, and a refusal with status 200', async () => {
    const refuse = (answer: string) => run(beforeAnswer(`if (!(${ALLOWED})) return ${answer};`));
    expect((await refuse('res.sendStatus(401)')).detail('foreign')).toContain('Ada Lind is already signed in');
    expect((await refuse("res.json({ error: 'No access' })")).detail('foreign')).toContain('does not tell the browser that the request was refused');
  });

  it('reports errors: a missing return, a rule before the check for null, and no answer', async () => {
    expect((await run(beforeAnswer(`if (!(${ALLOWED})) res.sendStatus(403);`))).detail('foreign')).toContain('Cannot set headers after they are sent');
    const early = START_JS.replace('  if (!invoice)', `  if (!(${ALLOWED})) return res.sendStatus(403);\n  if (!invoice)`);
    const { statuses, detail } = await run(early);
    expect(statuses[4]).toBe('fail');
    expect(detail('unknown')).toMatch(/invoice 5999, and the server reported an error: TypeError: .*invoices\.js, line \d+/);
    expect((await run(beforeAnswer(`if (!(${ALLOWED})) return;`))).detail('foreign')).toBe('Ada Lind asked for invoice 5013 and never got an answer.');
  });

  it('refuses a solution that only works for the visible data', async () => {
    const { statuses, detail } = await run(beforeAnswer("if (req.user.name === 'Emil Roth' || (req.user.name === 'Ada Lind' && invoice.id !== 5012)) return res.sendStatus(403);"));
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'pass', 'pass', 'fail']);
    expect(detail('second')).toContain('received invoice');
  });
});
