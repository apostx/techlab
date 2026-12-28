import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['patchMethod', 'untrustedInput', 'sqlText', 'authorization'];

export const situation = (
  <>
    <p>Members of the coworking space Loft Seven change their name, phone number and city on a profile page. The form has only these three fields. But this morning, a member had the role of an admin, and another one had €999.00 of credit. No admin had given it to them.</p>
    <p>Change the server code so that people can change these three fields, together or one at a time, and nothing else. Other fields may be ignored or refused.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select request 4 on the map, and read the SQL statement that it causes. Which part of the program decided that the column role is in this statement?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The form in the browser has three fields, but nobody has to use the form. Everything in <code>req.body</code>, also the names of the fields, comes from the <Term id="untrustedInput">other side</Term>.
        </p>
        <p>
          Your code must know which columns people may change. Write down the <Term id="allowList">allowed names</Term>, and not the forbidden ones. SQL accepts the same column in several spellings, so a list of forbidden names is never complete.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Write the list above the route:
          <pre>{`const ALLOWED = ['name', 'phone', 'city'];`}</pre>
        </li>
        <li>
          Use only the fields that are on it:
          <pre>{`const fields = Object.keys(req.body)
  .filter((field) => ALLOWED.includes(field));`}</pre>
        </li>
        <li>
          Leave the next line where it is. If no field is left, the server answers with status 400. Without it, the SQL statement would be incomplete.
        </li>
        <li>Send the requests again. Requests 4 to 9 must not change any other column.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The code took every field of the request and made a column of it. So the sender of the request decided which columns change. The page in the browser has no field for the role, but a request can be sent without the page, for example with curl.</p>
        <p>
          The names also became part of the SQL text. In request 8, the name of the field was <code>role = 'admin', city</code>, and the database read it as two columns.
        </p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>Now the server decides. Only the three names from its own list can become columns. The text from the request is only compared with them, and it never becomes part of the statement.</p>
        <p>A new column in the table is protected from the start, because nobody has added it to the list.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The list checks names and not values. A phone number can still be a text of ten thousand characters, or an object instead of a text. A real server checks type and length as well.</p>
        <p>Admins need another route to change a role. This route must check that the sender is an admin, and it should write down who changed what.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>You can refuse the whole request if it has an unknown field. Then mistakes in your own app are easier to find. Libraries such as Zod or Ajv check names, types and lengths with one schema.</p>
        <p>
          A fixed statement with <code>COALESCE(?, phone)</code> for each column also works, because its text never changes. Many ORMs have the same problem as the old code if you write <code>update(req.body)</code>. Give them an object that you built yourself.
        </p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is mass assignment?</h4>
        <p>The server copies all fields of a request into an object or a row, also those that the user must not change. Then somebody adds a field such as role to the request. I list the allowed fields on the server and take only these.</p>
      </div>
      <div>
        <h4>Why is a list of forbidden fields not enough?</h4>
        <p>It must contain every dangerous field in every spelling, now and in the future. When somebody adds a column, they have to remember the list. With a list of allowed fields, a forgotten entry only means that something does not work. It does not open a hole.</p>
      </div>
    </>
  );
}
