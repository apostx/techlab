import { expect, test } from '@playwright/test';
import * as unsafeSearch from '../src/labs/security/scenarios/unsafe-search/solutions';
import { runSolution, score, watchExternalRequests } from './helpers';

interface Course {
  path: string;
  title: string;
  editor: string;
  runButton: string;
  /** Checks that pass at the start, and all checks. */
  start: [number, number];
  /** Accessible name of a row on the map, and a part of its trace with the original solution. */
  trace: { row: string; text: string };
  /** A common wrong solution: how many checks pass, and what the feedback says. */
  wrong: { code: string; passes: number; feedback: string };
  fixed: { code: string; trace: string };
}

const COURSES: Course[] = [
  {
    path: '#/security/unsafe-search',
    title: 'Unsafe database search',
    editor: 'Server code for the search',
    runButton: 'Send searches',
    start: [1, 6],
    trace: { row: "Trace search x' UNION SELECT id, name, email FROM customers --", text: 'The database returned 3 rows. The visitor received 3 customers.' },
    wrong: { code: unsafeSearch.REMOVES_APOSTROPHES, passes: 4, feedback: "does not find: Captain's chair." },
    fixed: { code: unsafeSearch.FIXED, trace: 'The database returned 0 rows. The visitor received status 200 and no data.' },
  },
];

for (const { path, title, editor, runButton, start: [passing, all], trace, wrong, fixed } of COURSES) {
  test(`${title}: a learner finds, fixes and verifies the problem`, async ({ page }) => {
    const external = watchExternalRequests(page);
    await page.goto('./');
    await page.getByRole('link', { name: title }).click();
    await expect(score(page)).toHaveText(`${passing} of ${all} pass`);

    await page.getByRole('button', { name: trace.row, exact: true }).click();
    await expect(page.getByText(trace.text)).toBeVisible();
    for (const hint of ['clue', 'direction', 'walkthrough']) await page.getByRole('button', { name: `Show the ${hint}` }).click();

    await runSolution(page, editor, wrong.code, runButton);
    await expect(score(page)).toHaveText(`${wrong.passes} of ${all} pass`);
    await expect(page.getByText(wrong.feedback)).toBeVisible();

    await runSolution(page, editor, fixed.code, runButton);
    await expect(score(page)).toHaveText(`${all} of ${all} pass`);
    await expect(page.getByText(fixed.trace)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();

    // Work survives a reload. A reset starts again, and its undo brings the work back.
    await page.reload();
    await expect(score(page)).toHaveText(`${all} of ${all} pass`);
    await page.getByRole('button', { name: 'Reset scenario' }).click();
    await expect(score(page)).toHaveText(`${passing} of ${all} pass`);
    await page.getByRole('button', { name: 'Undo reset' }).click();
    await expect(score(page)).toHaveText(`${all} of ${all} pass`);

    await page.goto(path);
    expect(external).toEqual([]);
  });
}
