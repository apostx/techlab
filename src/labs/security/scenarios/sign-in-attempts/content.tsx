import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['passwordHash', 'tooManyRequests', 'dateNow'];

export const situation = (
  <>
    <p>Somebody got into Nils’s account at the online shop Oak &amp; Ember. The log of the server shows many wrong passwords for this account within one minute, each from another computer. Then one password was right.</p>
    <p>Change the server code so that nobody can guess like this. After three wrong passwords in a row for one account, the server locks the account for 15 minutes and answers with status 429, even if the password is right. After that, the account works as before. The right password sets the count back to zero.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select attempts 3 to 6 on the map. What does the server know at attempt 6 about the attempts before it? Look at the last two columns of the table in <code>schema.sql</code> as well.</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The server must remember something between two requests. The table already has a column for the number of failed attempts, and one for the end of the lock.
        </p>
        <p>There are three moments. Before you compare the password, look at the lock. After a wrong password, count, and set the lock at the third one. <Term id="dateNow">Date.now()</Term> gives you the time. After the right password, set the count to zero.</p>
        <p>
          Count for the account, and not for the computer. The guesses come from many computers.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Directly after the query, stop if the account is locked:
          <pre>{`if (user && user.locked_until > Date.now()) {
  return res.status(429).json({
    error: 'Please try again later',
  });
}`}</pre>
        </li>
        <li>
          In the block for the wrong password, count before you answer:
          <pre>{`if (user) {
  const attempts = user.failed_attempts + 1;
  const isLast = attempts >= MAX_ATTEMPTS;
  db.prepare(\`
    UPDATE users
    SET failed_attempts = ?, locked_until = ?
    WHERE id = ?
  \`).run(
    isLast ? 0 : attempts,
    isLast ? Date.now() + LOCK_TIME : null,
    user.id,
  );
}`}</pre>
        </li>
        <li>
          Before the last answer, set the count back:
          <pre>{`db.prepare(\`
  UPDATE users SET failed_attempts = 0
  WHERE id = ?
\`).run(user.id);`}</pre>
        </li>
        <li>Send the attempts again. Attempt 6 must get status 429, and attempt 11 status 200.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server compared each password correctly, but it forgot every attempt at once. So a program could try one password after the other. Short and common passwords are found within minutes.</p>
        <p>The guesses came from many computers. A limit for each computer would not have stopped them.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The server now counts in the row of the account. After three wrong passwords, it does not compare any password for 15 minutes. So the attacker has 12 guesses per hour instead of thousands.</p>
        <p>The lock also refuses the right password. If it did not, the attacker could simply continue, and the lock would stop only the wrong guesses.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>Anybody can now lock the account of somebody else with three wrong passwords. Many services slow the attempts down instead, or they ask for a second factor. An attacker can also try one common password for many accounts. For this, you need a limit for the whole server.</p>
        <p>
          Two requests at the same moment can both read the same count. Let the database do the sum: <code>SET failed_attempts = failed_attempts + 1</code>. And only existing accounts get status 429 here, so an attacker can find out which emails have an account.
        </p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>You can count by email in the memory of the server, or in a store such as Redis, where entries can end on their own. This also works for emails without an account. In memory, the count is lost with a restart, and two servers do not know about each other.</p>
        <p>The strongest protection is a second factor or a passkey. A list of common and stolen passwords helps too: refuse them when people choose their password.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How do you protect a login against guessing?</h4>
        <p>I limit the failed attempts for each account, and also for each address and for the whole system. After some failures, the next attempt has to wait. The answer never says if the email or the password was wrong. And I offer a second factor, because then a guessed password is not enough.</p>
      </div>
      <div>
        <h4>What is the danger of locking accounts?</h4>
        <p>An attacker can lock out real users on purpose. So the lock should be short, or it should only slow the attempts down. People who are already signed in stay signed in. A link by email can open the account earlier.</p>
      </div>
    </>
  );
}
