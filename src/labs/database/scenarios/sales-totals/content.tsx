import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['oneToMany', 'join', 'groupBy', 'aggregate', 'subquery'];

export const situation = (
  <>
    <p>Kestrel Outdoor sold camping gear to three countries in October. The payment provider received €633.40 for the eight orders. The sales report shows €1,246.90, and finance needs the right numbers for the tax return.</p>
    <p>Change the report query so that it shows the right number of orders, the right number of items and the right revenue for each country.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select order 3108 on the map, and then order 3102. For both orders, compare the total with the amount that the order adds to the revenue. How many rows does each order have in order_items?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          <Term id="join" /> builds one row for each pair of an order and an item row. Order 3102 has three item rows, so its total stands in three result rows. SUM adds it three times, and COUNT(*) counts three orders.
        </p>
        <p>
          The join must find only one row for each order. Use a <Term id="subquery">subquery</Term> that first adds up the items of each order. Then join its result with orders.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Write a query that returns one row for each order, with its number of items. You can run it alone and look at the result:
          <pre>{`SELECT order_id,
       SUM(quantity) AS items
FROM order_items
GROUP BY order_id`}</pre>
        </li>
        <li>
          Go back to the report query. Replace the table order_items with your new query. Put it in parentheses and keep the name i:
          <pre>{`JOIN (
  SELECT order_id,
         SUM(quantity) AS items
  FROM order_items
  GROUP BY order_id
) i ON i.order_id = o.id`}</pre>
        </li>
        <li>The column quantity is now inside the subquery. In the main query, replace <code>SUM(i.quantity)</code> with <code>SUM(i.items)</code>.</li>
        <li>Run the query and select order 3102 again. Then read the checks.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The query joined orders with order_items and added up the numbers after that. JOIN builds one row for each pair of an order and an item row, so order 3102 with its three item rows became three rows. Each of them contains the total of €212.00. SUM added it three times, and COUNT(*) counted three orders.</p>
        <p>The numbers for Sweden were right, because each Swedish order has only one item row. The number of items was right everywhere, because every item row was in the result once.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The subquery adds up the items first and returns one row for each order. The join then finds one partner for each order, so every order stays one row. COUNT and SUM see each order once, and the items are still complete.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>Every further table with several rows for one order causes the same problem again, for example payments or shipments. Each of these tables needs its own subquery. To find the problem early, count the rows of the query before and after you add a join.</p>
        <p>JOIN leaves out an order without item rows. In this shop, every order has at least one. If that can change, use a <Term id="leftJoin" />, as the revenue would be too low otherwise.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>A subquery in SELECT can read the number of items for each order, without any join. This is short for one column, but every further column from order_items needs its own subquery.</p>
        <p><code>COUNT(DISTINCT o.id)</code> counts every order once, so it corrects the number of orders. <code>SUM(DISTINCT o.total)</code> does not correct the revenue. <Term id="distinct" /> removes equal amounts, not repeated orders. Both Swedish orders cost €45.00, and the report would lose one of them.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>Why can a SUM be too high after a JOIN?</h4>
        <p>In a one-to-many relationship, a join repeats the row of the “one” side for each partner on the “many” side. If I then add up a column of the “one” side, each value counts several times. I calculate the sums of the “many” side in a subquery first, so that the join finds one row for each key.</p>
      </div>
      <div>
        <h4>Is DISTINCT a good way to repair such a report?</h4>
        <p>COUNT(DISTINCT id) is correct, because an id identifies one row. SUM(DISTINCT amount) is wrong as soon as two different rows have the same amount. SELECT DISTINCT can hide the repeated rows, but the query still builds them, and it also removes rows that are equal by chance.</p>
      </div>
    </>
  );
}
