import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['connectionPool', 'awaitDatabase', 'uniqueConstraint', 'sqlParameter'];

export const situation = (
  <>
    <p>Guests of the small hotel Tidewater book their rooms online. Every few days, the booking page stops working for everybody: it loads and loads, and no answer comes. The log of the server shows nothing at this moment, and the database has almost no work. After a restart, everything is fine again for some days.</p>
    <p>Change the server code so that it keeps answering. Valid bookings must be saved. Bookings that fail must still get an error status.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the requests one after the other, and look at the connections after each of them. Requests 1 and 2 both have an answer. What is different after request 2?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          <code>pool.connect()</code> takes a connection out of the <Term id="connectionPool">pool</Term>, and <code>client.release()</code> gives it back. Find every way out of the function. There are three: the room does not exist, the database reports an error, or everything works.
        </p>
        <p>
          You do not need a <code>release()</code> for each of them. JavaScript has a <Term id="tryFinally">block that always runs</Term>, also after a <code>return</code> and after an error.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Start a <code>try</code> block directly after the line with <code>pool.connect()</code>, and move the rest of the function into it.
        </li>
        <li>
          Remove the old <code>client.release()</code>, and give the connection back in <code>finally</code>:
          <pre>{`const client = await pool.connect();

try {
  // both queries and the answers
} finally {
  client.release();
}`}</pre>
        </li>
        <li>
          Do not add a <code>catch</code> block that ignores the error. The app must still learn that the booking failed.
        </li>
        <li>Send the bookings again. After each request, both connections must be free.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The function gave its connection back only at the end. If the room did not exist, it returned before that line. If the room was already taken, the database reported an error, and the function also ended early.</p>
        <p>Each of these requests kept one connection for good. After two of them, the pool was empty. From then on, <code>pool.connect()</code> waited for a connection that never came back. Waiting is not an error, so the log stayed empty.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>
          <code>finally</code> runs whenever the function leaves the <code>try</code> block: at its end, after a <code>return</code>, and after an error. So there is one line that gives the connection back, and no way around it.
        </p>
        <p>The error itself is not hidden. After <code>finally</code>, it goes on to Express, which answers with status 500.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>If more requests arrive than the pool has connections, some of them still have to wait. This is normal, as long as each request is short. A slow call to another service between <code>connect()</code> and <code>release()</code> blocks a connection for the whole time.</p>
        <p>
          The pool of <code>pg</code> waits forever by default. Set <code>connectionTimeoutMillis</code>, so that a request fails with a clear error instead. A taken room should also get status 409 and not 500.
        </p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>
          For single queries, use <code>pool.query()</code>. It takes a connection, runs the query and gives the connection back, also after an error. You only need <code>pool.connect()</code> if several statements must use the same connection, for example in a transaction.
        </p>
        <p>Many projects have one helper function that takes a connection, calls your code and gives the connection back. Then nobody has to remember it.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>A server stops answering, but the CPU and the database are idle. What do you check?</h4>
        <p>I think of requests that wait for something. I look at the pool: how many connections are in use, and how many requests wait. If all are in use and the database runs no query, some code took a connection and did not give it back. Paths with an early return or an error are the usual place.</p>
      </div>
      <div>
        <h4>Why not simply use a larger pool?</h4>
        <p>With a leak, a larger pool only fails later. And each connection costs memory in the database, which also has a limit for all servers together. First I make sure that every connection comes back. Then I choose the size from measurements.</p>
      </div>
    </>
  );
}
