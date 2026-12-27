import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['awaitDatabase', 'changedRows', 'writeLock', 'beginImmediate'];

export const situation = (
  <>
    <p>The pottery studio Clay &amp; Ember sells bowls online. The shop runs on two servers that share one database. When Ana and Ben ordered the last bowl at almost the same moment, both got a confirmation. After other sales, the table said that more bowls were left than there were on the shelf.</p>
    <p>Change the server code so that the stock is right whenever two orders arrive at the same time. An order must go through if there are enough bowls for it, and otherwise the customer must get a refusal.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select run 3 on the map and read its statements from top to bottom. Which number does Ana’s server know when it changes the stock? Is this number still true at that moment?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>Between the SELECT and the UPDATE of one server, the other server can do its whole work. A second SELECT only makes this gap smaller. The check and the change must happen in one step.</p>
        <p>
          A single UPDATE can do both. SQLite never runs two statements that write at the same time. Calculate the new stock in SQL, and put the check into WHERE. The number of <Term id="changedRows">changed rows</Term> then tells you whether there were enough bowls.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Remove the SELECT and the old UPDATE. Write this in their place:
          <pre>{`const { changes } = await db.run(\`
  UPDATE products
  SET stock = stock - ?
  WHERE id = ? AND stock >= ?\`,
  quantity, product, quantity);`}</pre>
        </li>
        <li>
          If no row changed, there were not enough bowls:
          <pre>{`if (changes === 0) {
  return res.status(409)
    .json({ error: 'Sold out' });
}`}</pre>
        </li>
        <li>Keep the INSERT after it. Run the orders and select run 3 again. Now one of the two orders is refused.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>Each server read the stock, calculated the new number in JavaScript, and wrote it back. In run 2, both read 5. Ben’s server wrote 4, and then Ana’s server wrote 3, as if Ben’s order did not exist. This is called a lost update.</p>
        <p>In run 3, both servers read that one bowl was left, and both sold it. One server alone would have the same problem, because with each <code>await</code> it can continue with another request.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The code no longer uses a number that can be old. While the UPDATE runs, no other statement can change the row. It compares and subtracts in one step.</p>
        <p>The second order then finds the new stock. If it is too low, WHERE matches no row, and nothing changes. The code sees this from <code>changes</code> and refuses the order.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The stock and the order are still two statements. If the server stops between them, a bowl is gone without an order. A transaction around both prevents this. The scenario “Inconsistent account balance” shows how.</p>
        <p>One UPDATE can check only the row that it changes. If a rule depends on several rows, for example on the sum of all open orders, you need one of the other ways.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p><strong>Lock first.</strong> With <code>BEGIN IMMEDIATE</code>, SQLite lets only one server into the transaction, and the other one waits. In PostgreSQL and MySQL, <code>SELECT … FOR UPDATE</code> locks only the rows that you read. This is called pessimistic locking.</p>
        <p><strong>Compare when you write.</strong> Add <code>AND stock = ?</code> with the old number, and start again if no row changed. This is called optimistic locking. Often a column with a version number is used for it.</p>
        <p><strong>A normal BEGIN is not enough.</strong> Here, SQLite then stops one of the orders with “database is locked”. PostgreSQL, with its default settings, reports nothing and loses the update.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is a lost update, and how do you prevent it?</h4>
        <p>Two requests read the same value, both calculate a new one, and the second write replaces the first. I let the database calculate, as in <code>stock = stock - 1</code>, with the condition in the same statement. If the logic is too complex for one statement, I lock the row before I read it, or I compare a version number when I write.</p>
      </div>
      <div>
        <h4>When do you choose optimistic locking, and when pessimistic?</h4>
        <p>Optimistic locking is good if two people rarely change the same row. Nobody waits, but the code must handle a conflict and try again. Pessimistic locking is better if conflicts are frequent. Then requests wait, so a transaction with a lock should be short and never wait for a user or another service.</p>
      </div>
    </>
  );
}
