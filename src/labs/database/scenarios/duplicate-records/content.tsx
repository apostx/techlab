import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['atLeastOnce', 'uniqueConstraint', 'uniqueNull', 'having'];

export const situation = (
  <>
    <p>The bookshop Pine &amp; Quill gets a message from its payment providers for each payment. If the shop does not answer in time, the provider sends the same message again. The shop then saves the payment twice. Order 72 costs €25.00, but the shop shows that the customer paid €50.00.</p>
    <p>Write a script that removes the extra rows and makes sure that a repeated message cannot be saved again. Customers may pay an order in parts, also in cash. No real payment may get lost or be refused.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the messages 2 and 3 on the map, and then 4 and 5. In both pairs, the order and the amount are equal. Which column tells you that only one of the pairs is the same payment?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          A payment is the same if the provider and the reference are equal. The reference alone is not enough: messages 1 and 6 have the same number, but come from different providers. Create a <Term id="uniqueConstraint">unique index</Term> on both columns.
        </p>
        <p>
          SQLite refuses to create this index while the table still has duplicates, so delete them first. Payments in cash have <Term id="uniqueNull">NULL</Term> as their reference. Your DELETE must not touch them.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Replace the query. Keep the first row of each payment and delete the others:
          <pre>{`DELETE FROM payments
WHERE provider_ref IS NOT NULL
  AND id NOT IN (
    SELECT MIN(id)
    FROM payments
    GROUP BY provider, provider_ref
  );`}</pre>
          Without the first condition, all payments in cash would form one group, and only one of them would stay.
        </li>
        <li>
          Add the rule for all future rows:
          <pre>{`CREATE UNIQUE INDEX
  payments_reference
ON payments
  (provider, provider_ref);`}</pre>
        </li>
        <li>Run the script and select the messages 8 and 11 on the map.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>Each message led to a new row with a new id. For the database, two rows with different ids are two payments. The columns that show the repetition were there, but no rule said that they must be different.</p>
        <p>The provider did nothing wrong. When it gets no answer, it cannot know whether the message was lost. It is better to send it twice than not at all.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The unique index says what makes a payment unique: the provider together with its reference. When a message is repeated, SQLite refuses the second row. The code in messages.js already handles this error and answers with status 200, so the provider stops.</p>
        <p>Real payments are not affected. Two parts of the same amount have different references, and two rows in cash have NULL, which the rule does not compare.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>Payments in cash have no reference. If somebody enters one twice by mistake, the database cannot see it. For this, the cash desk could give each payment its own number.</p>
        <p>On a real system, messages can arrive between DELETE and CREATE INDEX. Put both into one transaction. Also check first which rows you delete, because other tables may point to their ids.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>The code can look for the reference before it saves a payment. But two equal messages can arrive at the same moment. Then both find nothing, and both are saved. Only the database sees all rows at the time of saving.</p>
        <p>With <code>INSERT … ON CONFLICT DO NOTHING</code>, the code needs no try and catch. This also needs the unique index. For your own API, let the client send a number for each action and store it in the same way. This number is called an idempotency key.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How do you make sure that a repeated request has no second effect?</h4>
        <p>Each action gets a number that stays the same when it is repeated. I save this number in a column with a unique constraint, in the same transaction as the action. If the number already exists, I return the first result. Such an operation is called idempotent.</p>
      </div>
      <div>
        <h4>Why is a check in the code not enough to prevent duplicates?</h4>
        <p>Between the check and the insert, another request can save the same row. The more servers run, the more often this happens. A unique constraint is checked by the database at the moment of the insert, for all servers and also for scripts that go around the code.</p>
      </div>
    </>
  );
}
