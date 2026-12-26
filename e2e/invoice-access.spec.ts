import { expect, test, type Page } from '@playwright/test';
import { runSolution, score, watchExternalRequests } from './helpers';

const SCENARIO = '#/security/invoice-access';
const solution = (rule: string) => `import { app } from './app.js';
import { db } from './db.js';
import { requireSignIn } from './session.js';

app.get('/invoices/:id', requireSignIn, (req, res) => {
  const invoice = db.invoices.findOne({ id: Number(req.params.id) });
  if (!invoice) return res.sendStatus(404);
  ${rule}
  res.json(invoice);
});`;
const COMPANY_ONLY = solution('if (req.user.customerId !== invoice.customerId) return res.status(403).json({ error: "No access" });');
const FIXED = solution('if (req.user.role !== "finance" && req.user.customerId !== invoice.customerId) return res.status(403).json({ error: "No access" });');

const editor = (page: Page) => page.getByRole('textbox', { name: 'Server code for invoices' });
const sendRequests = (page: Page, code: string) => runSolution(page, 'Server code for invoices', code, 'Send requests');
const foreignRequest = (page: Page) => page.getByRole('button', { name: 'Trace request Ada Lind Northlight 5013' });

test('a learner finds, fixes and verifies the problem', async ({ page }) => {
  const external = watchExternalRequests(page);

  await page.goto('./');
  await page.getByRole('link', { name: /Customer can see another customer’s invoice/ }).click();
  await expect(score(page)).toHaveText('3 of 6 pass');

  await foreignRequest(page).click();
  await expect(page.getByText('The server read invoice 5013, which belongs to Birch & Sons. It sent the data of the invoice with status 200.')).toBeVisible();
  await expect(page.getByText('Cookie: session=demo-7f3a')).toBeVisible();
  await expect(page.getByText('"item": "Marquee 10 × 15 m"')).toBeVisible();

  await page.getByRole('button', { name: 'Show the clue' }).click();
  await expect(page.getByText('What does the server do differently for the second request?')).toBeVisible();

  await sendRequests(page, COMPANY_ONLY);
  await expect(score(page)).toHaveText('4 of 6 pass');
  await expect(page.getByText('Dara Quinn works in finance, but got status 403 for invoice 5013.')).toBeVisible();

  await sendRequests(page, FIXED);
  await expect(score(page)).toHaveText('6 of 6 pass');
  await expect(page.getByText('HTTP/1.1 403 Forbidden')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();

  // Work survives a reload, and the home page shows the result.
  await page.reload();
  await expect(score(page)).toHaveText('6 of 6 pass');
  await page.getByRole('link', { name: 'TechLab, all scenarios' }).click();
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();

  expect(external).toEqual([]);
});

test('reset restores the original code and can be undone', async ({ page }) => {
  await page.goto(SCENARIO);
  await sendRequests(page, FIXED);
  await expect(score(page)).toHaveText('6 of 6 pass');

  await page.getByRole('button', { name: 'Reset scenario' }).click();
  await expect(score(page)).toHaveText('3 of 6 pass');
  await expect(editor(page)).not.toContainText('finance');

  await page.getByRole('button', { name: 'Undo reset' }).click();
  await expect(score(page)).toHaveText('6 of 6 pass');
  await expect(editor(page)).toContainText('finance');
});

test('errors, output and endless loops do not end the exercise', async ({ page }) => {
  await page.goto(SCENARIO);
  await expect(score(page)).toHaveText('3 of 6 pass');

  await sendRequests(page, 'app.get(');
  await expect(page.getByRole('alert')).toContainText(/SyntaxError: .*\(invoices\.js, line 1\)/);
  await expect(score(page)).toHaveText('3 of 6 pass');

  await foreignRequest(page).click();
  await sendRequests(page, solution('console.log("reads", invoice.id, typeof localStorage, typeof fetch);'));
  await expect(page.getByText('reads 5013 undefined undefined')).toBeVisible();

  await sendRequests(page, solution('while (true) {}'));
  await expect(page.getByRole('alert')).toContainText('stopped after 1 second');
  await sendRequests(page, FIXED);
  await expect(score(page)).toHaveText('6 of 6 pass');
});

test('the other server files can be read but not changed', async ({ page }) => {
  await page.goto(SCENARIO);
  await page.getByRole('button', { name: 'session.js' }).click();
  await expect(page.getByRole('textbox', { name: 'Server code for sessions, read only' })).toContainText('requireSignIn');
  await page.getByRole('button', { name: 'data.js' }).click();
  await expect(page.getByRole('textbox', { name: 'Database tables, read only' })).toContainText("name: 'Birch & Sons'");
});
