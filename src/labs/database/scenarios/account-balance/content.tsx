import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['transaction', 'commitRollback', 'checkConstraint', 'foreignKey'];

export const situation = (
  <>
    <p>At the small bank Larkfield, customers send money to each other. In the evening, the bank adds up all accounts. The sum should always be €1,580.00, because money only moves from one account to another. But after a day with a few failed transfers, €145.00 are gone.</p>
    <p>Change the server code so that each transfer happens completely or not at all. This must also be true when the server loses its power in the middle of a transfer.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select transfer 2 on the map and read its statements from top to bottom. Which of them changed a row, and which one failed? Then compare it with transfer 3, which also failed but lost no money.</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          SQLite saves each statement at once. When the second one fails, the first one is already saved. Put the three statements into one <Term id="transaction">transaction</Term>. Then SQLite saves all of them together at the end.
        </p>
        <p>
          An error does not end the transaction. It stays open, and the next request cannot start its own. So your code must also handle the error and take the changes back with <Term id="commitRollback">ROLLBACK</Term>.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Start a transaction before the first statement, and save it after the last one:
          <pre>{`db.exec('BEGIN');
try {
  take.run(amount, sender);
  give.run(amount, receiver);
  note.run(sender, receiver, amount);
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}`}</pre>
        </li>
        <li>The line <code>throw error</code> passes the error on, so that the app gets status 500. Without it, the server would answer with 201, as if the transfer had worked.</li>
        <li>Send the transfers and select transfer 5. The power cut now happens before COMMIT, so the money is still there after the restart.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>A transfer needs three changes: take the money, give it to the receiver, and add a line to the history. The database did not know that they belong together. It saved each one as soon as it ran.</p>
        <p>In transfer 2, Lia’s account would have gone over its maximum, so the second statement failed. But the €50.00 had already left Nora’s account. The rules in the table did their job. They only protect one statement, not the three together.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>Between BEGIN and COMMIT, all changes are provisional. COMMIT saves them in one step. ROLLBACK removes them, and the accounts are as they were before the transfer.</p>
        <p>After a power cut, no code of yours can run. That is not necessary either: when SQLite opens the file again, it removes the changes of every transaction without a COMMIT.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>A transaction covers only this one database. If the code also sends an email or calls another bank, ROLLBACK cannot take this back. Do such things after COMMIT, or save a task in the same transaction and let another program work on it.</p>
        <p>The app does not learn what happened to transfer 5, because the answer never came. If it sends the transfer again, it needs a number for each transfer, so that the server can recognize a repetition. And a real server must also check that the sender is logged in and owns the account.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>Libraries have a function for this pattern. With better-sqlite3, <code>db.transaction(() =&gt; {'{ … }'})()</code> runs BEGIN, COMMIT and ROLLBACK for you. It also works here. With a pool of connections, as with PostgreSQL, all statements of a transaction must use the same connection.</p>
        <p>Checks before the first change, for example of the maximum, give the customer a better message. But they do not replace the transaction, because they cannot predict a power cut.</p>
        <p>Some banks save only the history and calculate each balance from it. Then a transfer is a single INSERT, which a database always saves completely or not at all.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What does “atomic” mean for a transaction?</h4>
        <p>All changes of the transaction are saved, or none of them. No other state can remain, even after an error or a power cut. It is the A in ACID. For example, money cannot leave one account without arriving in the other.</p>
      </div>
      <div>
        <h4>A statement in a transaction fails. What happens then?</h4>
        <p>That depends on the database. In SQLite, only the failed statement is taken back, and the transaction stays open. PostgreSQL refuses all further statements until the transaction ends. In both cases, the code must send ROLLBACK, or the connection stays blocked for the next request.</p>
      </div>
    </>
  );
}
