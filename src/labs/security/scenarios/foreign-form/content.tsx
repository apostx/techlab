import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['webOrigin', 'sameSiteCookie', 'fetchSite', 'middleware'];

export const situation = (
  <>
    <p>With the app Parcelfox, people follow their parcels and change the delivery address. Mara was signed in when she clicked on “Win a phone” on another website. Her next parcels went to an address that she did not know. Her password is safe, and nobody else was signed in to her account.</p>
    <p>Change the server code so that only pages of the app itself can change something. The parcel list must still open on the pages of partner shops.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select request 2 on the map, and then request 5. Compare what the browser sends. The cookie is the same, so what tells the server that the two requests come from different pages?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          A form can send its fields to any address, also to another site. The browser adds the cookies of the site that receives the request. So the cookie proves who is signed in, but not which page sent the request.
        </p>
        <p>
          The header <Term id="webOrigin">Origin</Term> names this page, and a page cannot change it. Compare it with <code>APP_ORIGIN</code> before the routes that change something. Compare the whole text, because another site can have a similar name.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Add a <Term id="middleware">middleware</Term> below <code>app.use(requireUser)</code>. It then runs before all routes:
          <pre>{`app.use((req, res, next) => {
  const isChange = req.method !== 'GET';
  if (isChange && req.get('Origin') !== APP_ORIGIN) {
    return res.sendStatus(403);
  }
  next();
});`}</pre>
        </li>
        <li>
          Keep the check of the method. The parcel list only reads data, and partner shops need it.
        </li>
        <li>Send the requests again. Only requests 2 and 3 may change the account.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The other website had a hidden form with a new address in it. The button “Win a phone” sent it to Parcelfox. Mara was signed in, so her browser added her cookie, and the server saw a normal request from Mara.</p>
        <p>A cookie with SameSite=Lax or Strict does not travel with a form from another site, and some browsers use Lax when a cookie says nothing. But this app had turned the protection off with SameSite=None, so that partner shops can show the parcel list.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The browser writes the address of the sending page into the header Origin. JavaScript on a page cannot change this header. The server now accepts a change only if the header has exactly the address of the app.</p>
        <p>
          The comparison uses the whole address. <code>parcelfox.example.prizes.example</code> starts with the same letters, but it belongs to somebody else. The forum has its own address as well, and its visitors can write their own texts there.
        </p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The rule protects only routes that change data with POST, PUT, PATCH or DELETE. A GET route must never change anything, because every link and every image can open it.</p>
        <p>The fix also does not help if an attacker can run JavaScript inside the app itself, for example through an unsafe comment. Such a script has the right Origin.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>
          The header <code>Sec-Fetch-Site</code> says the same in one word. Accept a change only if it is <code>same-origin</code>. The classic solution is a CSRF token: the server puts a secret value into each form and compares it when the form comes back.
        </p>
        <p>Best of all, use two cookies. The one for the parcel list on other sites can only read. The one for the account gets SameSite=Lax or Strict, so browsers do not send it with foreign forms. Use this together with the check of the header.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is CSRF?</h4>
        <p>Cross-site request forgery means that another website lets the browser of a user send a request to my app. The browser adds the cookie, so the request looks real. The attacker cannot read the answer, but the change has already happened.</p>
      </div>
      <div>
        <h4>How do you protect an app with cookies?</h4>
        <p>The session cookie gets SameSite=Lax or Strict. For every request that changes data, the server also checks the Origin header or a CSRF token. GET requests never change anything. An API that expects its token in the Authorization header does not have this problem, because browsers never add this header on their own.</p>
      </div>
    </>
  );
}
