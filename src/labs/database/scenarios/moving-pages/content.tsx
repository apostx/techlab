import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['limitOffset', 'sortSeveral', 'compareRows'];

export const situation = (
  <>
    <p>In the warehouse of the tool shop Copperline, people pack the open orders from a list on a tablet. The app loads four orders at a time, and more when somebody scrolls down. On busy days, some orders appear twice on the list. Others are missing, and customers wait for a parcel that nobody packed.</p>
    <p>Change the server code so that the list shows every open order exactly once, with the newest first. New orders arrive and others are cancelled while somebody scrolls. The app must still load small pages.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the first page on the map, then the new order, and then page 2. Where in the list did page 1 end? Where is this order now, and which place does page 2 start with?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          <Term id="limitOffset">OFFSET</Term> counts places from the top of the list. When an order arrives or disappears above, every order below it gets another place.
        </p>
        <p>
          The last order that the app shows is a better starting point than a number. Its time and id arrive with each request. Return the orders that come after it. Several orders can have the same time, so the list also needs the id to have <Term id="sortSeveral">one clear sequence</Term>.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Replace the page number with the last order. For page 1, take a time that is later than all others:
          <pre>{`const { lastTime = '9999', lastId = 0 } =
  req.query;`}</pre>
        </li>
        <li>
          Add a condition that compares both columns, and sort by both of them:
          <pre>{`WHERE status = 'open'
  AND (time, id) < (?, ?)
ORDER BY time DESC, id DESC
LIMIT ?`}</pre>
        </li>
        <li>
          Give the values in the same sequence:
          <pre>{`.all(lastTime, Number(lastId), PAGE_SIZE)`}</pre>
        </li>
        <li>Load the list again. Page 2 must now start with the order after the last one of page 1.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>For page 2, the server skipped four places and returned the next four. But a new order had arrived at the top, so the last order of page 1 was now in fifth place. The app received it again. When two orders at the top were cancelled, everything moved up, and page 3 skipped two orders.</p>
        <p>Four orders also had the same time, 09:41. The query sorted only by time, so the database was free to choose their sequence.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>Each page now starts after a certain order, and not after a certain number of orders. Changes above this order have no effect on what comes below it.</p>
        <p>The comparison <code>(time, id) &lt; (?, ?)</code> first looks at the time. Only if the times are equal, it looks at the id. This is exactly how ORDER BY sorts the list, so no order can fall between two pages.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>New orders arrive at the top, and somebody at the end of the list does not see them. The app needs a message such as “2 new orders” or has to load the list again from time to time.</p>
        <p>With this method, nobody can jump to page 7, because the server needs the last order of page 6. If the value of a column in the sequence changes, the row moves, and it can still be missed.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>Many APIs put the time and the id into one text, called a cursor, and return it with each page. The app sends it back and does not need to know what is in it.</p>
        <p>The condition can also be written with OR: the time is smaller, or it is equal and the id is smaller. An index on <code>(time, id)</code> keeps the query fast, also at the end of a long list. Look at the query plan, because not every database uses the index equally well for both forms. With OFFSET, the database has to read all rows that it skips.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is the problem with OFFSET for an endless list?</h4>
        <p>OFFSET counts rows from the start. If rows arrive or disappear between two requests, the next page repeats some rows or leaves some out. It also gets slower with every page, because the database reads the skipped rows. I use keyset pagination: the next page starts after the last row that the client has.</p>
      </div>
      <div>
        <h4>Why do you sort by a unique column as well?</h4>
        <p>If two rows have the same value, the database can return them in any sequence, and this can change between two queries. A page that starts “after 09:41” then skips other rows with this time. With the id as the last column, each row has exactly one place.</p>
      </div>
    </>
  );
}
