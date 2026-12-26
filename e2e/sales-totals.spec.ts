import { expect, test, type Page } from '@playwright/test';
import { runSolution, score, watchExternalRequests } from './helpers';

const SCENARIO = '#/database/sales-totals';
const ITEMS = 'SELECT order_id, SUM(quantity) AS items FROM order_items GROUP BY order_id';
const FIXED = `SELECT o.country, COUNT(*) AS orders, SUM(i.items) AS items, SUM(o.total) AS revenue
FROM orders o
JOIN (${ITEMS}) i ON i.order_id = o.id
GROUP BY o.country`;
const DISTINCT = `SELECT o.country, COUNT(DISTINCT o.id) AS orders, SUM(i.quantity) AS items, SUM(DISTINCT o.total) AS revenue
FROM orders o
JOIN order_items i ON i.order_id = o.id
GROUP BY o.country`;

const editor = (page: Page) => page.getByRole('textbox', { name: 'Report query' });
const runQuery = (page: Page, query: string) => runSolution(page, 'Report query', query, 'Run query');
const trace = (page: Page, order: number) => page.getByRole('button', { name: `Trace order ${order}` }).click();

test('a learner finds, fixes and verifies the problem', async ({ page }) => {
  const external = watchExternalRequests(page);

  await page.goto('./');
  await page.getByRole('link', { name: 'Incorrect sales totals' }).click();
  await expect(score(page)).toHaveText('2 of 5 pass');

  await trace(page, 3102);
  await expect(page.getByText('it adds €636.00 to the revenue of Portugal and counts as 3 orders.')).toBeVisible();

  await runQuery(page, DISTINCT);
  await expect(score(page)).toHaveText('3 of 5 pass');
  await expect(page.getByText('The report shows €45.00 for Sweden. The payment provider received €90.00.')).toBeVisible();
  await trace(page, 3103);
  await expect(page.getByText('it adds €0.00 to the revenue of Sweden and counts as 1 order.')).toBeVisible();

  // The first step of the walkthrough returns another result, which stays visible as a table.
  await runQuery(page, ITEMS);
  await expect(page.getByRole('region', { name: 'Query result' }).getByRole('row')).toHaveCount(9);

  await runQuery(page, FIXED);
  await expect(score(page)).toHaveText('5 of 5 pass');
  await trace(page, 3102);
  await expect(page.getByText('it adds €212.00 to the revenue of Portugal and counts as 1 order.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();

  // Work survives a reload, and the home page shows the result.
  await page.reload();
  await expect(score(page)).toHaveText('5 of 5 pass');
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
  await expect(editor(page)).toContainText('SUM(i.quantity)');

  await page.getByRole('button', { name: 'Undo reset' }).click();
  await expect(score(page)).toHaveText('5 of 5 pass');
  await expect(editor(page)).toContainText('SUM(i.items)');
});
