import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['queryPlan', 'scanAndSearch', 'dbIndex', 'compositeIndex', 'sortStep'];

export const situation = (
  <>
    <p>In the app of the office supplier Marigold, customers can look at their past orders. The page shows 20 orders and loads more when the customer scrolls. It gets slower every month, although nobody changed the code. Customer 7, a school authority with 6,000 orders, complains the most.</p>
    <p>Write a script with one or two indexes so that the database reads at most 100 rows for each page. The API must return the same orders as before.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select “order 1207” on the map, and then “history, customer 42”. Both return only a few rows. How many rows does SQLite read for each of them, and which word at the start of the plan is different?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          Without an index, SQLite has to look at every order to find those of one customer. An <Term id="dbIndex">index</Term> on customer_id helps customer 42. For customer 7, SQLite still reads 6,000 orders and <Term id="sortStep">sorts</Term> them, only to return the newest 20.
        </p>
        <p>
          The index can also contain the order of the rows. Use an <Term id="compositeIndex">index with two columns</Term>: first the column with the fixed value, then the column for the sorting.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Create the index. The name is free, and the order of the two columns matters:
          <pre>{`CREATE INDEX orders_customer_time
ON orders (customer_id, placed_at);`}</pre>
        </li>
        <li>Run the queries and select “history, customer 7”. The plan now starts with SEARCH, and the line about sorting is gone.</li>
        <li>Change the order of the columns and run the queries again. Compare the number of rows, and then change it back.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The query was correct, but the database had only one fast way into the table: the id of an order. To find the orders of a customer, it had to look at every row. With each new order, every page of every customer needed a little more work.</p>
        <p>LIMIT 20 did not help. To know which 20 orders are the newest, SQLite first had to find all orders of the customer and sort them.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The index is a sorted list, first by customer and then by time. All orders of customer 7 stand next to each other, the newest one at the end. SQLite jumps to this place, reads 20 entries backwards and stops.</p>
        <p>The next page works in the same way, because placed_at in its condition is the second column of the index. The number of rows no longer depends on the size of the table.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>An index needs space, and the database must update it for every new or changed order. That is why you create indexes for real queries and not for every column.</p>
        <p>This index does not help a search for all open orders, because this query has no customer. The number of rows is also not the time. On a real server, the time also depends on memory, disk and other queries. Measure there as well before and after the change.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>If the index also contains the column total, SQLite can answer the query from the index alone. The plan then says COVERING INDEX. This saves one step into the table for each row, but the index gets larger.</p>
        <p>The API already asks for the next page with the time of the last order. The alternative OFFSET 1000 must read and skip 1,000 rows, also with an index. If two orders can have the same time, add the id as a second sort column. Otherwise, a page can miss an order.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>A query is slow. How do you find the reason?</h4>
        <p>I look at the execution plan, with EXPLAIN QUERY PLAN in SQLite or EXPLAIN ANALYZE in PostgreSQL. I compare the number of rows that the database reads with the number that it returns. A full scan or a sort of many rows shows where an index can help. Then I measure again with realistic data.</p>
      </div>
      <div>
        <h4>How do you choose the order of columns in an index?</h4>
        <p>Columns with an equal sign in the condition come first. After them comes the column for a range or for the sorting. The index is sorted by the first column, so the database can use the second one only inside one value of the first. This is similar to a phone book, which helps with a last name but not with a first name alone.</p>
      </div>
    </>
  );
}
