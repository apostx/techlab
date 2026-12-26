import type { Page } from '@playwright/test';

export const score = (page: Page) => page.getByRole('region', { name: 'Checks' }).getByRole('status');

/** Replaces the solution and runs it. */
export async function runSolution(page: Page, editor: string, code: string, runButton: string) {
  // Selects and types like a person. fill() does both in one step, which the editor cannot follow in its Android mode.
  await page.getByRole('textbox', { name: editor }).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(code);
  await page.getByRole('button', { name: runButton }).click();
}

/** Collects requests to other hosts. The application must work without them. */
export function watchExternalRequests(page: Page): string[] {
  const external: string[] = [];
  page.on('request', (request) => {
    if (!/^(http:\/\/localhost:4173\/techlab\/|data:|blob:)/.test(request.url())) external.push(request.url());
  });
  return external;
}
