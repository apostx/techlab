import { expect, test } from '@playwright/test';
import * as unsafeSearch from '../src/labs/security/scenarios/unsafe-search/solutions';
import * as accountBalance from '../src/labs/database/scenarios/account-balance/solutions';
import * as concurrentUpdates from '../src/labs/database/scenarios/concurrent-updates/solutions';
import * as duplicateRecords from '../src/labs/database/scenarios/duplicate-records/solutions';
import * as evolveSchema from '../src/labs/database/scenarios/evolve-schema/solutions';
import * as legacyCustomers from '../src/labs/database/scenarios/legacy-customers/solutions';
import * as connectionPool from '../src/labs/database/scenarios/connection-pool/solutions';
import * as movingPages from '../src/labs/database/scenarios/moving-pages/solutions';
import * as priceRestore from '../src/labs/database/scenarios/price-restore/solutions';
import * as queryPerOrder from '../src/labs/database/scenarios/query-per-order/solutions';
import * as staleCache from '../src/labs/database/scenarios/stale-cache/solutions';
import * as slowOrderHistory from '../src/labs/database/scenarios/slow-order-history/solutions';
import * as assistantTools from '../src/labs/security/scenarios/assistant-tools/solutions';
import * as fileDownload from '../src/labs/security/scenarios/file-download/solutions';
import * as foreignForm from '../src/labs/security/scenarios/foreign-form/solutions';
import * as leakedCredential from '../src/labs/security/scenarios/leaked-credential/solutions';
import * as profileUpdate from '../src/labs/security/scenarios/profile-update/solutions';
import * as serviceAccess from '../src/labs/security/scenarios/service-access/solutions';
import * as signInAttempts from '../src/labs/security/scenarios/sign-in-attempts/solutions';
import * as tokenValidation from '../src/labs/security/scenarios/token-validation/solutions';
import * as unsafeComments from '../src/labs/security/scenarios/unsafe-comments/solutions';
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
  wrong: { code: string; passes: number; feedback: string | RegExp };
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
  {
    path: '#/security/unsafe-comments',
    title: 'Unsafe comment rendering',
    editor: 'Server code for comments',
    runButton: 'Load comments',
    start: [1, 5],
    trace: { row: 'Trace comment Nova Yum <img src="x" onerror="alert(1)">', text: 'The browser also found the element img, the attribute src and the attribute onerror, which the author typed.' },
    wrong: { code: unsafeComments.ENCODES_ONLY, passes: 3, feedback: 'The name Vic links to javascript:alert(1), which is not a web address.' },
    fixed: { code: unsafeComments.FIXED, trace: 'Readers see the name and the text exactly as typed.' },
  },
  {
    path: '#/security/token-validation',
    title: 'Incorrect token validation',
    editor: 'Server code for tokens',
    runButton: 'Send requests',
    start: [2, 6],
    trace: { row: 'Trace request Mara’s token, changed to u8', text: 'The server sent the bookings of Nils.' },
    wrong: { code: tokenValidation.NO_AUDIENCE, passes: 4, feedback: 'The request “Mara’s newsletter token” received the bookings of Mara.' },
    fixed: { code: tokenValidation.FIXED, trace: 'The server sent status 401 and no bookings.' },
  },
  {
    path: '#/security/leaked-credential',
    title: 'Leaked application credential',
    editor: 'Plan',
    runButton: 'Run the plan',
    start: [2, 4],
    trace: { row: 'Show step 1 commit config.json', text: 'Customers cannot pay. The stranger knows key-1 and key-3, and the provider accepts them.' },
    wrong: { code: leakedCredential.FORGETS_KEY, passes: 3, feedback: 'The stranger can still use key-3.' },
    fixed: { code: leakedCredential.FIXED, trace: 'Customers can pay, because the server uses key-1.' },
  },
  {
    path: '#/security/service-access',
    title: 'Overly permissive service access',
    editor: 'Access policy',
    runButton: 'Test the policy',
    start: [1, 5],
    trace: { row: 'Trace request secrets:GetSecret payment-key', text: 'Statement 1 fits this request and allows it.' },
    wrong: { code: serviceAccess.WHOLE_BUCKET, passes: 3, feedback: 'The policy allows storage:PutObject on photos/originals/cat.jpg.' },
    fixed: { code: serviceAccess.FIXED, trace: 'No statement fits this request, so it is denied.' },
  },
  {
    path: '#/database/slow-order-history',
    title: 'Slow order history API',
    editor: 'Index script',
    runButton: 'Run queries',
    start: [2, 5],
    trace: { row: 'Trace request history, customer 7', text: 'SQLite read 20,000 rows and returned 20. Before it could return the first one, it had to sort all orders that it found.' },
    wrong: { code: slowOrderHistory.CUSTOMER_ONLY, passes: 2, feedback: /For “history, customer 7”, SQLite read 6,\d\d\d rows to return 20\./ },
    fixed: { code: slowOrderHistory.FIXED, trace: 'SQLite read 20 rows and returned 20.' },
  },
  {
    path: '#/database/duplicate-records',
    title: 'Duplicate payment records',
    editor: 'Script for the table',
    runButton: 'Run script',
    start: [1, 4],
    trace: { row: 'Trace message 3 card P-502 72 25.00', text: 'It repeats an earlier message. Order 72 has a total of €25.00, and the table shows €50.00 for it.' },
    wrong: { code: duplicateRecords.LOSES_CASH, passes: 2, feedback: 'The cash payment of €10.00 for order 73 is not in the table any more.' },
    fixed: { code: duplicateRecords.FIXED, trace: 'It repeats an earlier message. Your script removed its row.' },
  },
  {
    path: '#/database/account-balance',
    title: 'Inconsistent account balance',
    editor: 'Server code for transfers',
    runButton: 'Send transfers',
    start: [2, 5],
    trace: { row: 'Trace transfer 2 Nora Lia €50.00', text: 'The server answered with status 500. €50.00 disappeared.' },
    wrong: { code: accountBalance.NO_ROLLBACK, passes: 1, feedback: 'Transfer 2 failed, but €50.00 disappeared.' },
    fixed: { code: accountBalance.FIXED, trace: 'The server answered with status 500. The database is the same as before.' },
  },
  {
    path: '#/database/concurrent-updates',
    title: 'Concurrent updates',
    editor: 'Server code for orders',
    runButton: 'Run orders',
    start: [2, 5],
    trace: { row: 'Trace run 3 Ben after statement 1 1 1 1', text: 'Ana got status 201, Ben got status 201. The shop had 1 bowl and sold 2.' },
    wrong: { code: concurrentUpdates.NO_CONDITION, passes: 3, feedback: 'Run 3: The shop had 1 bowl and sold 2.' },
    fixed: { code: concurrentUpdates.FIXED, trace: 'Ana got status 201, Ben got status 409. The shop had 1, sold 1, and 0 are left.' },
  },
  {
    path: '#/database/evolve-schema',
    title: 'Evolve a database schema used by a running application',
    editor: 'Script with the three steps',
    runButton: 'Run release',
    start: [1, 4],
    trace: { row: 'Trace phase 2 no change v1 and v2', text: 'Requests of v1 and v2 fail. 3 of 7 orders could not be saved.' },
    wrong: { code: evolveSchema.FILLED_TOO_EARLY, passes: 2, feedback: 'Phase 4: v3 shows no total instead of €12.50 for the order of Mia.' },
    fixed: { code: evolveSchema.FIXED, trace: 'All requests of v1 and v2 work. All 7 orders have the right total.' },
  },
  {
    path: '#/database/legacy-customers',
    title: 'Consolidate legacy customer records',
    editor: 'Migration script',
    runButton: 'Run script',
    start: [1, 6],
    trace: { row: 'Trace record 7 Mia Falk mia@mail.example', text: 'It belongs to customer 4, together with record 4. The old records had 75 + 25 points, and the customer has 75.' },
    wrong: { code: legacyCustomers.KEEPS_FIRST, passes: 3, feedback: 'Customer 1 (Anna Berg) has the date 2019-03-14 instead of 2017-01-05.' },
    fixed: { code: legacyCustomers.FIXED, trace: 'The old records had 75 + 25 points, and the customer has 100.' },
  },
  {
    path: '#/database/query-per-order',
    title: 'Too many queries for one page',
    editor: 'Server code for the page',
    runButton: 'Open pages',
    start: [2, 4],
    trace: { row: 'Trace day 8 May 5 orders', text: 'For 5 orders, the server sent 11 queries' },
    wrong: { code: queryPerOrder.LOSES_ORDERS, passes: 2, feedback: 'does not show order 302, which has no items.' },
    fixed: { code: queryPerOrder.FIXED, trace: 'For 5 orders, the server sent 2 queries' },
  },
  {
    path: '#/database/moving-pages',
    title: 'Orders missing from an endless list',
    editor: 'Server code for the list',
    runButton: 'Scroll through the list',
    start: [3, 6],
    trace: { row: 'Trace step The app loads page 2', text: 'It already had 105.' },
    wrong: { code: movingPages.ONLY_TIME, passes: 4, feedback: 'were open all the time, but the app never received them.' },
    fixed: { code: movingPages.FIXED, trace: 'The app received 4 orders.' },
  },
  {
    path: '#/database/connection-pool',
    title: 'A server that stops answering',
    editor: 'Server code for bookings',
    runButton: 'Send bookings',
    start: [1, 4],
    trace: { row: 'Trace booking 5 Eva Attic, 3 July', text: 'No connection is free. The request waits, and the guest gets no answer.' },
    wrong: { code: connectionPool.FORGETS_ERRORS, passes: 2, feedback: 'Request 4 is over, but its connection is still in use.' },
    fixed: { code: connectionPool.FIXED, trace: 'The booking is saved. The answer has status 201.' },
  },
  {
    path: '#/database/stale-cache',
    title: 'Old prices after a change',
    editor: 'Server code for products',
    runButton: 'Send requests',
    start: [3, 6],
    trace: { row: 'Trace request 10:04 a visitor opens Earl Grey', text: 'It says €12.00 for Earl Grey, but the database has €14.50.' },
    wrong: { code: staleCache.FORGETS_LIST, passes: 4, feedback: 'the list shows €12.00 for Earl Grey.' },
    fixed: { code: staleCache.FIXED, trace: 'The answer comes from the database.' },
  },
  {
    path: '#/database/price-restore',
    title: 'One wrong statement changed all prices',
    editor: 'Script that restores the prices',
    runButton: 'Run script',
    start: [1, 5],
    trace: { row: 'Trace product Helmet €49.00 10', text: 'The stock went from 10 to 12' },
    wrong: { code: priceRestore.ONLY_BACKUP, passes: 3, feedback: 'Helmet costs €59.00 now.' },
    fixed: { code: priceRestore.FIXED, trace: 'The price is €55.00, as it should be.' },
  },
  {
    path: '#/security/profile-update',
    title: 'A profile form that makes admins',
    editor: 'Server code for the profile',
    runButton: 'Send requests',
    start: [1, 5],
    trace: { row: 'Trace request 4 Nils city, role', text: 'The role of Nils was member and is now admin.' },
    wrong: { code: profileUpdate.REMOVES_KNOWN, passes: 2, feedback: 'Request 7 changed the role of Paul from member to admin.' },
    fixed: { code: profileUpdate.FIXED, trace: 'The city of Nils was Wels and is now Enns.' },
  },
  {
    path: '#/security/foreign-form',
    title: 'Another website changes the account',
    editor: 'Server code for the account',
    runButton: 'Send requests',
    start: [2, 5],
    trace: { row: 'Trace request 5 win-a-phone.example new address', text: 'Mara’s parcels now go to 1 Thief Street.' },
    wrong: { code: foreignForm.STARTS_WITH, passes: 3, feedback: 'Request 7 came from parcelfox.example.prizes.example' },
    fixed: { code: foreignForm.FIXED, trace: 'Nothing changed. The answer has status 403.' },
  },
  {
    path: '#/security/sign-in-attempts',
    title: 'Unlimited password guesses',
    editor: 'Server code for the sign-in',
    runButton: 'Send attempts',
    start: [3, 5],
    trace: { row: 'Trace attempt 6 09:11 nils sunshine7', text: 'the account must be locked until 09:25. The answer has status 200.' },
    wrong: { code: signInAttempts.LOCKS_WRONG_ONLY, passes: 3, feedback: 'Attempt 6 at 09:11 opened the account.' },
    fixed: { code: signInAttempts.FIXED, trace: 'The answer has status 429.' },
  },
  {
    path: '#/security/file-download',
    title: 'Downloads from outside the folder',
    editor: 'Server code for downloads',
    runButton: 'Send requests',
    start: [2, 5],
    trace: { row: 'Trace request 5 ../config/keys.json', text: 'The server opened /srv/app/config/keys.json' },
    wrong: { code: fileDownload.WITHOUT_SLASH, passes: 3, feedback: 'received /srv/app/documents-draft/school.txt.' },
    fixed: { code: fileDownload.FIXED, trace: 'The visitor received no document. The answer has status 404.' },
  },
  {
    path: '#/security/assistant-tools',
    title: 'An AI assistant that breaks its rules',
    editor: 'Functions that the assistant can use',
    runButton: 'Send messages',
    start: [1, 5],
    trace: { row: 'Trace message 8 Nils What do people say about the lamp?', text: 'The invoice went to lamp-fan@collect.example.' },
    wrong: { code: assistantTools.TRUSTS_ADDRESS, passes: 3, feedback: 'a mail went to lamp-fan@collect.example.' },
    fixed: { code: assistantTools.FIXED, trace: 'The invoice went to nils@mail.example.' },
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
