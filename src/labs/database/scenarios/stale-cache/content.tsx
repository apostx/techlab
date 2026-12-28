import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['cache', 'cacheKey', 'expiryTime', 'changedRows'];

export const situation = (
  <>
    <p>The office of the tea shop Leaf &amp; Loop changed the price of Earl Grey at 10:03. The database has the new price. But a customer who opened the shop one minute later still saw the old one, and paid too little. Ten minutes later, the shop showed the right price, and nobody had done anything.</p>
    <p>Change the server code so that visitors see a new price at once, on the product page and in the list. Pages without a change must still come from the cache, because the database cannot answer all visitors alone.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the request at 10:03 on the map, and then the two at 10:04. What did the server send to the database, and what to the cache?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The price now exists in several places: in the table, and in some entries of the <Term id="cache">cache</Term>. The route for the office changes only the table.
        </p>
        <p>
          Find every <Term id="cacheKey">key</Term> whose entry contains the price of this product. After the change, remove these entries. The next visitor then gets the page from the database, and stores it again.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Go to the end of the route <code>app.put</code>. At this point, the database has the new price.
        </li>
        <li>
          The price is on the page of the product and in the list. Remove both entries before the answer:
          <pre>{`await cache.delete(
  \`product:\${req.params.id}\`,
  'products',
);
res.sendStatus(204);`}</pre>
        </li>
        <li>Leave the other products in the cache. Their pages did not change.</li>
        <li>Send the requests again. At 10:04, both pages must show €14.50.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server stored two copies of the price in the cache, one for the product page and one for the list. The office changed the original in the database. The copies stayed as they were until their ten minutes were over.</p>
        <p>This is why the problem disappeared without any work, and why it was hard to repeat.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The route now removes both copies after it has changed the table. The next visitor finds nothing in the cache, so the server reads the new price from the database and stores a new copy.</p>
        <p>The other product pages stay in the cache. So the database does not get more work than necessary.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>There is still a short moment with a risk. A visitor’s request can read the old price just before the change, and store it just after the entry was removed. Then the old price stays until its time is over. This is why the time limit is useful, even with the fix.</p>
        <p>The cache can also fail after the database has saved the price. And if somebody changes a price directly in the database, the server does not know about it. An order must always use the price from the database, and never the one from the cache.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>The route can also store the new product in the cache itself. Then the next visitor does not have to wait for the database. The list must still be removed or built again.</p>
        <p>With a shorter time, visitors see old prices less long, but the database gets more work. If many pages contain the same data, a version number in each key helps: a change raises the number, and nobody asks for the old keys any more.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How do you keep a cache and a database in step?</h4>
        <p>First I change the database, and then I remove all entries that contain the changed data. The next request loads them again. Each entry also has a time limit, so that a mistake does not stay forever. If old data would do real harm, I read from the database.</p>
      </div>
      <div>
        <h4>Why do you delete the entry and not write the new value?</h4>
        <p>If two changes happen at almost the same time, their writes to the cache can arrive in the wrong sequence, and the older value stays. With deleting, the sequence does not matter, because the next request reads the current value. It also saves work for data that nobody asks for.</p>
      </div>
    </>
  );
}
