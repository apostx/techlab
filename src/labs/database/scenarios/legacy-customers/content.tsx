import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['trimLower', 'groupBy', 'insertOrIgnore', 'substr', 'caseWhen', 'reconciliation'];

export const situation = (
  <>
    <p>The garden centre Fern &amp; Field is replacing its old customer database. Staff typed the old records by hand for years. Some people are in it twice, dates have two formats, and some email addresses are missing. A first script moved the data, but customers now complain that their points are gone.</p>
    <p>Change the script so that each email address becomes exactly one customer, by the rules in <code>schema.sql</code>. No points may get lost. Records without an email address belong in the table <code>rejected</code>, with a reason.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Look at the table “Reconciliation” on this page. How many points are missing? Then select records 4 and 7 on the map. Both belong to the same customer. What happened to the points of record 7, and which words in the script allow this without an error?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The script decides for each old record alone. But a new customer can come from several records. Put the records of one person into a <Term id="groupBy">group</Term>, and calculate the earliest date and the sum of the points from it.
        </p>
        <p>
          The group must use the <Term id="trimLower">clean email address</Term>, or records 1 and 3 stay two people. Use the same clean address when you fill the table moved. Everything that is not in it afterwards belongs in the table rejected.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Replace the first statement:
          <pre>{`INSERT INTO customers
  (name, email, joined, points)
SELECT
  MIN(name),
  LOWER(TRIM(email)),
  MIN(CASE
    WHEN joined LIKE '__.__.____'
    THEN SUBSTR(joined, 7) || '-'
      || SUBSTR(joined, 4, 2) || '-'
      || SUBSTR(joined, 1, 2)
    ELSE joined
  END),
  SUM(points)
FROM old_customers
WHERE email LIKE '%@%'
GROUP BY LOWER(TRIM(email));`}</pre>
          MIN finds the earliest date only if all dates start with the year.
        </li>
        <li>
          In the second statement, compare the clean address:
          <pre>{`JOIN customers
  ON customers.email =
     LOWER(TRIM(old.email));`}</pre>
        </li>
        <li>
          Add a third statement for the rest:
          <pre>{`INSERT INTO rejected
  (old_id, reason)
SELECT id, 'no email address'
FROM old_customers
WHERE id NOT IN (
  SELECT old_id FROM moved
);`}</pre>
        </li>
        <li>Run the script. In the reconciliation, the line “missing” must now show 0 twice.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>Records 4 and 7 have the same address. The table customers allows each address only once, and INSERT OR IGNORE skipped the second record without a message. The 25 points of record 7 disappeared with it.</p>
        <p>For records 1 and 3, the opposite happened. Their addresses differ only in capital letters and spaces, but for the database they are two different texts. So Anna became two customers. And the record of Karl Moss was in no new table at all, so nobody could notice that it was missing.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>GROUP BY with the clean address finds all records of a person. One customer comes from the whole group, with the earliest date and the sum of the points.</p>
        <p>The table rejected takes everything that is not in the table moved. So every old record is in exactly one of the two tables. This is also true for problems that nobody has thought of yet.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The same address does not always mean the same person. Couples and small companies often share one. And one person can have two addresses, as perhaps Paul Stone does. A script cannot decide this. Ask the business for a rule before you join records, because it is hard to separate them later.</p>
        <p>The numbers in the reconciliation can be right by chance, for example when two mistakes cancel each other out. Also compare some records by hand, and keep the old table until all questions are answered.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>You can first copy the clean values into a separate table or a view, and then use it in all three statements. With many rules, this is easier to read and to test than one large SELECT.</p>
        <p>For larger moves, teams often write a program that reads the records in small portions. If the old system stays in use for some time, the script must be able to run again. Then it needs <code>ON CONFLICT DO UPDATE</code>, and it must not add the same points twice.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How do you check that a data migration was complete?</h4>
        <p>I compare both sides: the number of old records must be equal to the moved ones plus the rejected ones. I do the same with sums that matter to the business, such as points or open payments. Counting rows alone is not enough, because joined duplicates change the number. I also test some records by hand, above all the unusual ones.</p>
      </div>
      <div>
        <h4>What do you do with records that break the rules?</h4>
        <p>I do not skip them silently, and I do not invent values. I save them in a separate table with the reason and the old id, so that somebody can correct them. Before the real migration, I run the script on a copy, look at the most frequent reasons and discuss new rules with the business.</p>
      </div>
    </>
  );
}
