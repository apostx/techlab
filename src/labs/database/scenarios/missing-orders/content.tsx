import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['primaryKey', 'foreignKey', 'join', 'null'];

export const situation = (
  <>
    <p>Kestrel Outdoor sells camping gear. Its payment provider shows 8 paid orders for 2–8 November, €668.60. The weekly report shows only 6 orders, €547.60, so finance cannot close the week.</p>
    <p>Change the report query so that it lists every order of the week once, with a customer name in each row.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Two orders of this week are not in the report. Select one of them on the map, and then select an order that is in the report. Where do the two paths differ?</p>,
  },
  {
    name: 'Direction',
    body: (
      <p>
        The missing orders have <Term id="null" /> in customer_id, so no customer row meets the condition after ON. <Term id="join" /> builds a result row only when it finds a pair. You need a join that keeps an order even when there is no customer for it.
      </p>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>Replace JOIN with <Term id="leftJoin" /> and run the query. All eight orders are now in the report.</li>
        <li>Two rows still have no customer name. Replace <code>c.name AS customer</code> with <code>COALESCE(c.name, 'Guest') AS customer</code>. <Term id="coalesce" /> returns the text Guest when the name is NULL.</li>
        <li>Run the query again and read the checks.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>Orders 1043 and 1046 were placed without an account, so their customer_id is NULL. The query used JOIN, which builds a result row only when an order and a customer meet the condition <code>c.id = o.customer_id</code>. A comparison with NULL is never true. These two orders found no customer, and JOIN left them out. The database reported no error, because the query did exactly what it says.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p><Term id="leftJoin" /> keeps every order that passes the date filter. For an order without a customer, it puts NULL in the customer columns. <Term id="coalesce" /> then replaces the empty name with a text that finance can import.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>Most conditions on customers in WHERE remove these orders again. For example, <code>WHERE c.email LIKE '%.com'</code> is not true when c.email is NULL. Write such a condition after ON if the orders must stay.</p>
        <p>The report also shows Guest when a customer_id is empty because of a bug in the shop. Count these orders regularly if that would be a problem.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>A subquery in SELECT can read the name for each order. It gives the same report, but every further customer column needs its own subquery.</p>
        <p>You can also add one customer row named Guest and link these orders to it. JOIN then finds a customer for every order. The price is that Guest looks like a real person in every other query that counts customers.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <h3>In an interview</h3>
      <div>
        <div>
          <h4>What is the difference between INNER JOIN and LEFT JOIN?</h4>
          <p>INNER JOIN returns only pairs of rows that meet the condition. LEFT JOIN also returns the rows of the left table that have no partner, with NULL in the columns of the right table. I use LEFT JOIN when the left table must stay complete, for example in a report that has to contain every order.</p>
        </div>
        <div>
          <h4>Why can a LEFT JOIN still lose rows?</h4>
          <p>The database applies WHERE to the joined rows. A comparison with a column of the right table is not true for the NULL values that LEFT JOIN added, so WHERE removes those rows. The same comparison after ON keeps them.</p>
        </div>
      </div>
    </>
  );
}
