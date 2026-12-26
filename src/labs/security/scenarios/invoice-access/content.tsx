import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['session', 'middleware', 'authentication', 'authorization', 'ownership', 'refusalCodes'];

export const situation = (
  <>
    <p>Orrin Rentals rents event equipment to other companies. Their employees sign in to a portal and open the invoices there. Ada Lind from Northlight changed the number in the address from 5012 to 5013. The portal then showed what Birch &amp; Sons had rented and for how much.</p>
    <p>Change the server so that customers can open all invoices of their own company, but none of another company. Finance staff of Orrin still need every invoice. Nobody else may get one.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the two requests from Ada Lind on the map, first 5012 and then 5013. Compare the company that Ada works for with the company that the invoice belongs to. What does the server do differently for the second request?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          requireSignIn does the <Term id="authentication">authentication</Term>: it finds the user and stores the row in <code>req.user</code>. The handler never uses this value. It sends the invoice to every user who is signed in.
        </p>
        <p>
          The missing part is the <Term id="authorization">authorization</Term>. Before the server sends the invoice, compare <code>customerId</code> of the user with <code>customerId</code> of the invoice. For finance staff, use <code>role</code>. You find both columns in data.js.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Go to the line before <code>res.json(invoice)</code>. At this point the server knows the user and the invoice. Write down who may open it:
          <pre>{`const allowed =
  req.user.role === 'finance' ||
  req.user.customerId === invoice.customerId;`}</pre>
        </li>
        <li>
          Refuse the request for everyone else:
          <pre>{`if (!allowed) {
  return res.status(403)
    .json({ error: 'No access' });
}`}</pre>
          Keep the word return. Without it, the handler goes on and tries to send the invoice as well.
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
        <p>requireSignIn looked up the session and stored the user in <code>req.user</code>. The handler then read the invoice with the number from the address and sent it. It never compared the invoice with the user. Every signed-in user could open every invoice by changing the number: Ada from Northlight, and also Emil from the warehouse.</p>
        <p>The server reported no error, because nothing failed. It knew the user, and the invoice existed.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The server now makes a decision for each invoice. A customer needs the same customerId as the invoice, and finance staff need the role finance. Everyone else is refused. This includes roles that Orrin adds later, because the rule lists who may open an invoice and not who may not.</p>
        <p>The user cannot change the values in this decision. They come from the session and the database. A customerId that the browser sends would not be safe, because the sender can write any number into it.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The rule protects this one route. Another route that returns invoices, such as a PDF download, needs the same rule. Put the rule into one function that all these routes call. Test each route with a user of another company.</p>
        <p>A list that shows only the invoices of one company does not protect the others, because a user can still type another number into the address. Long random ids are hard to guess, but people share links, and ids appear in logs. Such ids do not replace the rule.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>For customers, the query can contain the rule: <code>findOne({'{ id, customerId: req.user.customerId }'})</code> finds nothing when the invoice belongs to another company. The server then sends status 404, and the invoice never leaves the database. Finance staff need a query without customerId.</p>
        <p>Some databases can apply such a rule to every query on a table. PostgreSQL calls this row-level security. It also protects a route whose author forgot the rule. For this, the server must tell the database for which user it runs each query.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is the difference between authentication and authorization?</h4>
        <p>Authentication finds out who sends a request, for example with a session cookie. Authorization decides whether this user may perform an action on an object. A server needs both. In this portal, the session was correct, but no code checked whether the invoice belonged to the company of the user.</p>
      </div>
      <div>
        <h4>How do you stop users from reading the data of others by changing an id?</h4>
        <p>For every object, the server compares the owner with the user from the session before it returns the object. I refuse by default, keep the rule in one place, and test it with a user who must not have access. This weakness is called insecure direct object reference (IDOR). The OWASP list for APIs calls it broken object level authorization (BOLA).</p>
      </div>
    </>
  );
}
