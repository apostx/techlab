import { expect, test, type Page } from '@playwright/test';

/** Width of the content beyond the screen. */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const SCENARIOS = ['#/database/missing-orders', '#/database/sales-totals', '#/database/slow-order-history', '#/database/duplicate-records', '#/database/account-balance', '#/database/concurrent-updates', '#/database/evolve-schema', '#/database/legacy-customers', '#/database/query-per-order', '#/database/moving-pages', '#/database/connection-pool', '#/database/stale-cache', '#/database/price-restore', '#/security/invoice-access', '#/security/unsafe-search', '#/security/unsafe-comments', '#/security/token-validation', '#/security/leaked-credential', '#/security/service-access', '#/security/profile-update', '#/security/foreign-form', '#/security/sign-in-attempts', '#/security/file-download', '#/security/assistant-tools'];

for (const path of ['./', '#/database', '#/security', ...SCENARIOS, '#/no/such-page']) {
  test(`${path} fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}

/** Every ResizeObserver reports once and then stays silent, so the page keeps the state right after a resize. */
const freezeObservers = () => {
  const Original = window.ResizeObserver;
  window.ResizeObserver = class extends Original {
    constructor(callback: ResizeObserverCallback) {
      let reported = false;
      super((entries, observer) => {
        if (!reported) callback(entries, observer);
        reported = true;
      });
    }
  };
};

for (const path of SCENARIOS) for (const moment of ['before', 'after']) {
  test(`${path} fits every width with all hints open, ${moment} it reacts to a resize`, async ({ page }) => {
    if (moment === 'before') await page.addInitScript(freezeObservers);
    await page.goto(path);
    for (const hint of ['clue', 'direction', 'walkthrough']) await page.getByRole('button', { name: `Show the ${hint}` }).click();
    await page.getByRole('button', { name: /^(Trace|Show step)/ }).nth(1).click();
    for (const width of [320, 412, 720, 820, 1130, 1240, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      if (moment === 'before') expect(await overflow(page), `at ${width} px`).toBeLessThanOrEqual(0);
      else await expect.poll(() => overflow(page), { message: `at ${width} px` }).toBeLessThanOrEqual(0);
    }
  });
}

test('unknown links lead back to the scenarios', async ({ page }) => {
  await page.goto('#/no/such-page');
  await page.getByRole('link', { name: 'Show all scenarios' }).click();
  await expect(page.getByRole('heading', { name: 'Database Lab' })).toBeVisible();
});
