import { expect, test, type Page } from '@playwright/test';
import { runSolution, score, watchExternalRequests } from './helpers';

const SCENARIO = '#/database/missing-orders';
const FIXED = `SELECT o.id, COALESCE(c.name, 'Guest') AS customer, o.total
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.placed_on BETWEEN '2026-11-02' AND '2026-11-08'`;

const editor = (page: Page) => page.getByRole('textbox', { name: 'Report query' });

const runQuery = (page: Page, query: string) => runSolution(page, 'Report query', query, 'Run query');

test('a learner finds, fixes and verifies the problem', async ({ page }) => {
  const external = watchExternalRequests(page);

  await page.goto('./');
  await page.getByRole('link', { name: /^Start: Missing orders/ }).click();
  await expect(score(page)).toHaveText('2 of 5 pass');

  await page.getByRole('button', { name: 'Trace order 1043' }).click();
  await expect(page.getByText('customer_id is NULL, so the order points to no customer. The order is not in the report.')).toBeVisible();

  await page.getByRole('button', { name: 'Show the clue' }).click();
  await expect(page.getByText('Where do the two paths differ?')).toBeVisible();

  await runQuery(page, FIXED.replace("COALESCE(c.name, 'Guest')", 'c.name'));
  await expect(score(page)).toHaveText('3 of 5 pass');
  await expect(page.getByText('2 rows have no customer name: 1043, 1046.')).toBeVisible();

  await runQuery(page, FIXED);
  await expect(score(page)).toHaveText('5 of 5 pass');
  await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();

  // Work survives a reload, and the home page shows the result.
  await page.reload();
  await expect(score(page)).toHaveText('5 of 5 pass');
  await expect(editor(page)).toContainText('LEFT JOIN');
  await page.getByRole('link', { name: 'TechLab, all scenarios' }).click();
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();

  expect(external).toEqual([]);
});

test('reset restores the original query and can be undone', async ({ page }) => {
  await page.goto(SCENARIO);
  await runQuery(page, FIXED);
  await expect(score(page)).toHaveText('5 of 5 pass');

  await page.getByRole('button', { name: 'Reset scenario' }).click();
  await expect(score(page)).toHaveText('2 of 5 pass');
  await expect(editor(page)).not.toContainText('LEFT JOIN');
  await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeHidden();

  await page.getByRole('button', { name: 'Undo reset' }).click();
  await expect(score(page)).toHaveText('5 of 5 pass');
  await expect(editor(page)).toContainText('LEFT JOIN');
});

test('errors and other results do not end the exercise', async ({ page }) => {
  await page.goto(SCENARIO);
  await expect(score(page)).toHaveText('2 of 5 pass');

  await runQuery(page, 'SELEC 1');
  await expect(page.getByRole('alert')).toContainText('SQLite: near "SELEC": syntax error');
  await expect(score(page)).toHaveText('2 of 5 pass');

  await runQuery(page, 'SELECT id FROM orders WHERE customer_id IS NULL');
  await expect(page.getByRole('region', { name: 'Query result' }).getByRole('cell')).toHaveText(['1043', '1046']);

  await runQuery(page, 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT count(*) FROM n');
  await expect(page.getByRole('alert')).toContainText('stopped after 4 seconds', { timeout: 8000 });
  await runQuery(page, FIXED);
  await expect(score(page)).toHaveText('5 of 5 pass');
});

test('definitions open with the keyboard and close with Escape', async ({ page }) => {
  await page.goto(SCENARIO);
  await page.getByRole('button', { name: 'Show the clue' }).click();
  await page.getByRole('button', { name: 'Show the direction' }).click();
  const term = page.getByRole('region', { name: 'Hints' }).getByRole('button', { name: 'NULL' });
  await term.focus();
  await page.keyboard.press('Enter');
  const definition = page.getByText('NULL is different from the number 0', { exact: false }).last();
  await expect(definition).toBeVisible();
  await expect(definition).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(definition).toBeHidden();
  await expect(term).toBeFocused();
});
