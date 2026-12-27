import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['rollingRelease', 'alterTable', 'backfill', 'roundCast', 'migrationTool'];

export const situation = (
  <>
    <p>The cheese shop Rind &amp; Rye stores the total of an order in euros. Because decimal numbers are not exact, some monthly reports are wrong by a cent. The next version of the app will store whole cents in a new column, <code>total_cents</code>. The first try changed the table in one go. From that moment on, nobody could order until the last version was running.</p>
    <p>Write the three steps of the change. The app must work in every phase of the release, also while two versions run at the same time. No order may lose its total, and in the end the old column must be gone.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select phase 1 on the map. Only v1 is running, and all its requests fail. Open v1.js and compare its statements with the columns of the table. Then find out which versions use the column total, and until when they run.</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>A change that only adds something does not disturb the old version. So add the new column first, and remove the old one last, when no running version uses it.</p>
        <p>
          Between them, <Term id="backfill">copy the totals</Term> of the old orders. The right moment is important: as long as v1 is running, it saves new orders without total_cents. And v3 cannot read an order without it.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          In step 1, only add the column:
          <pre>{`ALTER TABLE orders
ADD COLUMN total_cents INTEGER;`}</pre>
        </li>
        <li>
          In step 2, v1 is gone, and v2 writes both columns. Now copy the totals that are still missing:
          <pre>{`UPDATE orders
SET total_cents = ROUND(total * 100)
WHERE total_cents IS NULL;`}</pre>
          ROUND is necessary, because 19.99 * 100 is a little less than 1999.
        </li>
        <li>
          In step 3, only v3 is running. It does not use the old column:
          <pre>{`ALTER TABLE orders
DROP COLUMN total;`}</pre>
        </li>
        <li>Run the release and select the phases one after the other. Watch how the table changes.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The new table was right for v3, but v1 was still running. All its statements name the column total. When this column disappeared, every request failed. The table changed in one moment, but the app needs a while to change, because its servers restart one after the other.</p>
        <p>For the same reason, it is not enough to stop v1 quickly. There is always a time in which two versions use the same table.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>Each step fits the versions before and after it. The new column does not disturb v1, which never mentions it. v2 writes both columns, so v1 and v3 can both read its orders. The old column goes only when nobody uses it.</p>
        <p>Step 2 runs after v1 has stopped. So no new order without total_cents can appear after the copy, and v3 finds a value in every order. This order of steps is called “expand and contract”.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>Until step 3, you can go back to v2 at any time. After it, the old column and its values are gone. Teams often wait some days before they remove a column, and make a backup first.</p>
        <p>On a large table, one UPDATE for all rows can block other writes for minutes. There, you copy a few thousand rows at a time. The condition <code>total_cents IS NULL</code> lets you stop and continue at any point.</p>
        <p>This page tests one order per version in each phase. For a real release, count the orders and compare the sum of both columns before you remove one.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>A trigger in the database can fill the new column whenever v1 saves an order. Then you can copy the totals in step 1 already. But somebody must remember to remove the trigger.</p>
        <p>If the shop may close for ten minutes at night, you can stop the app, change everything at once, and start the new version. This is simpler, but if the change fails, the shop stays closed longer.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How do you rename a column while the application is running?</h4>
        <p>Not with one statement, because the old version would fail at once. I add the new column, release a version that writes both, and copy the old values. Then I release a version that uses only the new column. When no old version runs any more, I remove the old column.</p>
      </div>
      <div>
        <h4>A migration fails in the middle. What do you do?</h4>
        <p>It depends on the database. In SQLite and PostgreSQL, I can run a step in a transaction, so a failure leaves the old table. MySQL saves each change of a table at once. There, I keep steps small and write them so that they can run again. If the data has already changed, a new step forward is often safer than the way back.</p>
      </div>
    </>
  );
}
