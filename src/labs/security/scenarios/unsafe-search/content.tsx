import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['untrustedInput', 'like', 'sqlText', 'union', 'sqlParameter'];

export const situation = (
  <>
    <p>Tidewater sells boat equipment online. Every visitor can use the search box. A customer reports that the search for “captain’s chair” ends with an error. A security tester typed other texts and received the names and emails of customers.</p>
    <p>Change the server so that a search returns the published products with the search text in their name, for any text. No search may show an unpublished product or data of a customer.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the search for “rope” on the map, and then “captain’s chair”. The marked part of the statement is what the visitor typed. Which character ends the text after LIKE in each statement?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The server puts the search text into the statement. The apostrophe in “captain’s chair” <Term id="sqlText">ends the text</Term> too early, and the database reads the rest as SQL. A visitor can use this to add conditions or a second query.
        </p>
        <p>
          The database must receive the search text apart from the statement. Use an <Term id="sqlParameter">SQL parameter</Term>. If you only remove some characters or words, “captain’s chair” or “union flag” finds nothing.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          In the statement, replace the text after LIKE, together with its two apostrophes, with a question mark:
          <pre>{`AND name LIKE ?`}</pre>
        </li>
        <li>
          Give the value to <code>all()</code>. The percent signs belong to the pattern, so they are now part of the value:
          <pre>{'.all(`%${search}%`)'}</pre>
        </li>
        <li>Send the searches again. Select “captain’s chair” on the map and look at the statement and the value.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server built the statement from two parts: its own SQL and the text of the visitor. The database received one text and could not know who wrote which part. After an apostrophe, it read the words of the visitor as SQL.</p>
        <p>With <code>OR 1=1</code>, the condition was true for every row, so unpublished products appeared. With UNION, a second query read the table customers. This problem is called SQL injection.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The statement now has a question mark in place of the search text. It is the same for every search. The database reads this statement first, so the visitor can no longer change what it does. The search text arrives as a value, and an apostrophe in it is a normal character.</p>
        <p>The fix also repairs the search for “captain’s chair”. The error and the leak had the same cause.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>A parameter protects only the place where you use it. Every other statement that contains text from a request needs one as well.</p>
        <p>A parameter cannot stand for a column. If visitors can choose the sort order, compare their choice with a fixed list of columns in your code. The characters % and _ also keep their meaning in LIKE: a search for “%” still finds every published product. That shows no secret data, but it can surprise a user.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>Query builders and ORMs send values as parameters for you. Most of them also have a function for SQL that you write yourself, and there the problem can come back. Writing each apostrophe twice works in SQLite, but it is easy to forget in one place, and other databases have more special characters.</p>
        <p>In addition, limit what a statement can read. The database user of the public search needs no access to the table customers. SQLite has no users, but PostgreSQL and MySQL do.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is SQL injection, and how do you prevent it?</h4>
        <p>SQL injection happens when a program builds a statement from text that a user can control. The database then runs parts of this text as SQL. I send every value as a parameter, so the statement never depends on the input. Names of tables and columns come from a fixed list in the code.</p>
      </div>
      <div>
        <h4>Why is it not enough to block dangerous characters or words?</h4>
        <p>A list of blocked texts is never complete, because SQL allows many ways to write the same thing. It also refuses normal input, such as the name O’Neill or a product called “Union flag”. A parameter needs no such list, because the database never reads the value as SQL.</p>
      </div>
    </>
  );
}
