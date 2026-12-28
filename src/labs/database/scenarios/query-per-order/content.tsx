import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['roundTrip', 'join', 'leftJoin', 'inList'];

export const situation = (
  <>
    <p>The staff of the flower shop Petal &amp; Post opens a page with all orders of a day. Usually it is there at once. But on 10 May, which was Mother’s Day, it took so long that the staff wrote the orders on paper. The database was not busy, and each single query was fast.</p>
    <p>Change the server code so that each page needs at most three queries, however many orders there are. The page must show the same orders, customers and items as before.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select 7 May on the map, and then 10 May. Compare the number of orders with the number of queries. Which queries in the list look the same except for one number?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The function in <code>orders.map()</code> runs once for each order, and it sends two queries each time. Each query is a <Term id="roundTrip">round trip</Term> to the database.
        </p>
        <p>
          Ask for all rows of the day at once. The names of the customers can come with the orders, through a <Term id="join">JOIN</Term>. A second query can load the items of all these orders. Then your code puts the items to their orders.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Load the name with the orders:
          <pre>{`SELECT orders.id,
       customers.name AS customer
FROM orders
JOIN customers
  ON customers.id = orders.customer_id
WHERE orders.day = ?
ORDER BY orders.id`}</pre>
        </li>
        <li>
          After it, load all items of the day with one more query:
          <pre>{`const items = db.prepare(\`
  SELECT items.order_id, items.product,
         items.quantity
  FROM items
  JOIN orders ON orders.id = items.order_id
  WHERE orders.day = ?
  ORDER BY items.id
\`).all(req.query.day);`}</pre>
        </li>
        <li>
          Build the answer without any query:
          <pre>{`res.json(orders.map((order) => ({
  ...order,
  items: items
    .filter((item) => item.order_id === order.id)
    .map(({ product, quantity }) =>
      ({ product, quantity })),
})));`}</pre>
        </li>
        <li>Open the pages again. Each day must now show two queries.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server sent one query for the orders, and then two more for each order. With 12 orders, that was 25 queries. The code waits for each answer before it sends the next query, so the times add up.</p>
        <p>This is called the N+1 problem: one query for a list, and then one for each of its N entries. In a test with two orders, nobody notices it.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The server now asks for all rows of the day in two queries. A busy day has more rows, but not more queries. The database is good at finding many rows at once, and the way to it is only taken twice.</p>
        <p>The orders and the items stay in separate queries. So a gift card, which has no items, is still on the page.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The page still loads all orders of a day. With thousands of orders, it needs pages of a fixed size as well. The columns in WHERE and JOIN also need an index, or the database reads the whole table for each query.</p>
        <p>The code looks through all items for each order. For a page this is fast enough. For very long lists, put the items into a Map with the order id as its key.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>One query with a LEFT JOIN to the items also works. It returns one row for each item, so your code must join the rows of an order again. A normal JOIN would lose the orders without items.</p>
        <p>You can also collect the ids of the orders and load the items with <code>WHERE order_id IN (…)</code>. Many ORMs do this when you ask for the related data at once, for example with <code>include</code> in Prisma. The library DataLoader does it for GraphQL servers.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is the N+1 problem?</h4>
        <p>A program loads a list with one query, and then sends one more query for each entry. The number of queries grows with the list, and each one has to travel to the database and back. I load the related rows together, with a JOIN or with one query for all ids.</p>
      </div>
      <div>
        <h4>How do you find it in a real application?</h4>
        <p>I look at the queries of one request, in the log or in a tracing tool. Many equal queries that differ only in an id are the typical sign. A test can also count the queries for a short and for a long list. The numbers should be the same.</p>
      </div>
    </>
  );
}
