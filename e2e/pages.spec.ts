import { expect, test, type Page } from '@playwright/test';

/** Width of the content beyond the screen. */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const path of ['./', '#/database/missing-orders', '#/security/invoice-access', '#/no/such-page']) {
  test(`${path} fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}

for (const path of ['#/database/missing-orders', '#/security/invoice-access']) {
  test(`${path} fits the screen at every width with all hints open`, async ({ page }) => {
    await page.goto(path);
    for (const hint of ['clue', 'direction', 'walkthrough']) await page.getByRole('button', { name: `Show the ${hint}` }).click();
    await page.getByRole('button', { name: /^Trace/ }).nth(1).click();
    for (const width of [320, 412, 720, 820, 1130, 1240, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await overflow(page), `at ${width} px`).toBeLessThanOrEqual(0);
    }
  });
}

test('unknown links lead back to the scenarios', async ({ page }) => {
  await page.goto('#/no/such-page');
  await page.getByRole('link', { name: 'Show all scenarios' }).click();
  await expect(page.getByRole('heading', { name: 'Database Lab' })).toBeVisible();
});
