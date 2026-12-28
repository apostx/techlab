import { expect, test, type Page } from '@playwright/test';
import { score } from './helpers';

const saveProgress = (page: Page, progress: Record<string, object>) =>
  page.addInitScript((data) => localStorage.setItem('techlab.progress.v1', data), JSON.stringify(progress));

const main = (page: Page) => page.getByRole('main');

test('the side bar opens one lab at a time', async ({ page }) => {
  await page.goto('./');
  await expect(main(page).getByRole('listitem')).toHaveCount(24);
  await page.getByRole('link', { name: /^Cybersecurity Lab/ }).click();
  await expect(main(page).getByRole('listitem')).toHaveCount(11);
  await expect(page).toHaveTitle('Cybersecurity Lab | TechLab');
  await expect(main(page).getByRole('link', { name: /^Start: Customer can see/ })).toBeVisible();
  await page.goBack();
  await expect(main(page).getByRole('heading', { name: 'Database Lab' })).toBeVisible();
});

test('the home page offers the scenario that was opened last', async ({ page }) => {
  for (const [path, title] of [['#/security/unsafe-search', 'Unsafe database search'], ['#/database/sales-totals', 'Incorrect sales totals']] as const) {
    await page.goto(path);
    await expect(score(page)).toContainText('pass');
    await page.getByRole('link', { name: 'TechLab, all scenarios' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByRole('link', { name: `Continue: ${title}` })).toBeVisible();
  }
});

test('a click anywhere in a row opens the scenario', async ({ page }) => {
  await page.goto('./');
  // The link covers its row, so Playwright would wait for the text to be free. The click itself is a real one.
  await page.getByText('Isolation, locking, lost updates').click({ force: true });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Concurrent updates');
});

test('after the last scenario, there is nothing left to start', async ({ page }) => {
  await page.goto('./');
  const paths = await main(page).getByRole('listitem').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')!.replace('#/', '')));
  await saveProgress(page, Object.fromEntries(paths.map((path) => [path, { solved: true }])));
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You solved all 24 scenarios');
  await expect(main(page).getByRole('link', { name: /^(Start|Continue):/ })).toHaveCount(0);
});

test('the home page fits every width', async ({ page }) => {
  await page.goto('./');
  for (const width of [320, 412, 767, 768, 1023, 1024, 1240, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `at ${width} px`).toBeLessThanOrEqual(0);
  }
});
