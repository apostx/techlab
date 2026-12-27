import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['jwt', 'claims', 'signature', 'bearerToken', 'tryCatch'];

export const situation = (
  <>
    <p>The ferry company Saltwick has an app in which users see their bookings. After the sign-in, the app gets a token and sends it with every request. Mara changed the user id in her token from u7 to u8, and the app showed her the bookings of Nils. A token from last week also still works.</p>
    <p>Change the server so that it accepts only tokens that the sign-in service of Saltwick issued for bookings and that are not expired. For all other requests, the app needs status 401. It then shows the sign-in page.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select “Mara, signed in today” on the map, and then “Mara’s token, changed to u8”. Compare the payloads and the lines about the signature. Then look at auth.js: which parts of the token does the server use?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          <code>jwt.decode</code> only reads the payload, and everyone can write a payload. The <Term id="signature">signature</Term> shows whether the sign-in service created it. Open jwt.js and look for the function that checks it.
        </p>
        <p>
          This function needs the key from config.js. The signature of the newsletter token is right, so you also have to compare the <Term id="claims">claim</Term> aud with the name of this service. The function throws an error for a token that is not valid.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Import the values from config.js at the top of auth.js:
          <pre>{`import { SERVICE, TOKEN_KEY }
  from './config.js';`}</pre>
        </li>
        <li>
          Replace the line with <code>jwt.decode</code> and the condition below it:
          <pre>{`let claims;

try {
  claims = jwt.verify(token, TOKEN_KEY, {
    audience: SERVICE,
  });
} catch {
  return res.status(401)
    .json({ error: 'Please sign in' });
}`}</pre>
          Without try and catch, an expired token leads to status 500.
        </li>
        <li>Send the requests again and read the checks.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server read the user id from the payload and trusted it. It never calculated the signature. Everyone can change a payload or write a new one, so everyone could become any user.</p>
        <p>The token contained the information that was needed to notice this. The signature did not fit the changed payload, and exp was in the past. But a token does not check itself. The server has to do it for every request.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p><code>jwt.verify</code> calculates the signature again with the key of the company. It gets the same value only if the sign-in service created exactly this payload. After that, the server can trust the claims.</p>
        <p>The function then compares exp with the clock and aud with the name of the service. The second comparison matters because the newsletter uses the same key. Without it, a token from a less important service opens the bookings.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>A stolen token still works until it expires. The server cannot see who sends it. That is why tokens should live for a short time, and why they do not belong into logs or addresses.</p>
        <p>The server also cannot end a valid token early, for example after a sign-out. For this, it needs a list of ended tokens or a session in the database. Then a token has fewer advantages over a <Term id="session">session</Term>.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>A separate gateway can check the tokens before a request reaches the services. The services must then refuse requests that did not come through the gateway. Between several companies, use signatures with a private and a public key. A service can then check tokens but cannot create them.</p>
        <p>Do not write this check yourself. Use a tested library, and tell it which algorithms you accept. In some old libraries, a token with the algorithm “none” passed without a signature.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>How does a server validate a JWT?</h4>
        <p>It checks the signature with its key and a fixed list of algorithms. Then it checks the claims: exp for the end, aud for the service, and iss for the service that issued the token, if there are several. Only then does it use the user id. If one check fails, it answers with 401.</p>
      </div>
      <div>
        <h4>What is the difference between a signed and an encrypted token?</h4>
        <p>A signature protects against changes, but everyone can read the token. So a JWT must not contain secrets, such as a password. Encryption hides the content. Most tokens in web applications are only signed.</p>
      </div>
    </>
  );
}
