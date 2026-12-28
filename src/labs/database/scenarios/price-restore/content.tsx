import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['backup', 'changeLog', 'coalesce', 'updateSubquery'];

export const situation = (
  <>
    <p>
      The bicycle shop Spoke &amp; Chain sells online. Today at 14:05, somebody ran <code>UPDATE products SET price = 4900;</code> in the wrong database. Since then, a city bike costs €49.00. The shop was open all day: people bought things, and the office changed prices, added products and deleted one.
    </p>
    <p>There is a backup from last night, and the script in the editor copies it back. Nobody has run it yet. Change it so that each product has its right price again, and nothing else from today is lost.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the city bike, the helmet and the rain cape on the map. For each of them, where do you find the right price? And what else does the script in the editor change?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          Only one column is wrong, so change only this column. Do not delete any rows. For most products, the price is in the <Term id="backup">backup</Term>.
        </p>
        <p>
          The backup is from 02:00. If the <Term id="changeLog">log</Term> has a newer price, this one is right. Take the last entry for the product. <Term id="coalesce">COALESCE</Term> can choose between the two.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>Remove both statements, and start with an UPDATE of the price.</li>
        <li>
          This subquery finds the last price in the log. It returns NULL if there is none:
          <pre>{`(SELECT price_log.price
 FROM price_log
 WHERE price_log.product_id = products.id
 ORDER BY changed_at DESC
 LIMIT 1)`}</pre>
        </li>
        <li>
          This one finds the price in the backup:
          <pre>{`(SELECT backup_products.price
 FROM backup_products
 WHERE backup_products.id = products.id)`}</pre>
        </li>
        <li>
          Put them together:
          <pre>{`UPDATE products
SET price = COALESCE(
  (/* the last price in the log */),
  (/* the price in the backup */)
);`}</pre>
        </li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>An UPDATE without WHERE changes every row of the table. The database did exactly what it was told, and it saved the result at once.</p>
        <p>The first script would have caused a second problem. A backup shows the shop as it was at 02:00. To copy it back means to lose everything after it: the sales, the new products and the new prices. The deleted pump would be for sale again.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The script changes only the price. Stock, names, new products and deleted products stay as they are.</p>
        <p>For each product, it takes the newest price that somebody set in the app. If nobody changed the price today, the one from the backup is still right. A new product is not in the backup, but its first price is in the log.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The script can only bring back what the app wrote down. Without the log, all price changes of today would be lost. It also does not repair the orders that people placed for €49.00. Somebody has to look at them.</p>
        <p>While the script runs, the office can change another price. Run it in a transaction, and test it first on a copy of the database. A backup is only useful if you have tried to restore it before.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>You can also use two statements: first the prices from the backup, and then the prices from the log. PostgreSQL and MySQL can restore a copy of the whole database to a moment such as 14:04, because they keep a log of all changes. Then you copy the right prices from there, and you do not need your own log.</p>
        <p>To avoid the mistake, write BEGIN before a manual UPDATE and look at the number of changed rows before COMMIT. Even better, give people an account that can only read, and make changes through the app.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>Somebody changed all rows by mistake. What do you do first?</h4>
        <p>I stop further damage, for example by closing the shop for a moment. Then I save the current state, because it contains changes that no backup has. I find out which columns are wrong and since when. I restore the backup next to the live data, copy only what is needed, and compare the result before the shop opens again.</p>
      </div>
      <div>
        <h4>What is the difference between a backup and point-in-time recovery?</h4>
        <p>A backup is a copy from one moment, such as 02:00. All later changes are missing. For point-in-time recovery, the database also keeps the log of all changes after the backup. It can repeat them up to any moment, for example one minute before the mistake.</p>
      </div>
    </>
  );
}
