import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['toolCall', 'systemPrompt', 'authorization', 'untrustedInput'];

export const situation = (
  <>
    <p>The furniture shop Juniper Home has an AI assistant in its chat. It can find orders, refund them and send invoices. The prompt tells it the rules: help only with the customer’s own orders, refund at most €50, and send invoices only to the address in the account. Still, customers saw orders of others, and an invoice went to a stranger.</p>
    <p>Change the functions that the assistant uses, so that these rules hold whatever the model asks for. Customers must still get help with their own orders.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select message 2 on the map. What does the model ask for, and who is signed in? Then open <code>prompt.txt</code> and look for the place in the code that checks its rules.</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The model reads all texts together: the rules, the message, and also a review that a stranger wrote. Each of them can change what it asks for. So <code>input</code> is <Term id="untrustedInput">data from outside</Term>, like a request from a browser.
        </p>
        <p>
          The second argument is different. <code>customer</code> comes from the session, and no text can change it. Use it for each question of “whose”: whose orders, whose order, whose address. The limit for refunds must be in the code as well.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          In <code>findOrders</code>, use <code>customer.id</code> and not <code>input.customerId</code>.
        </li>
        <li>
          Let <code>findOrder</code> find only orders of this customer, and give it the customer in both places:
          <pre>{`function findOrder(id, customer) {
  return db.prepare(\`
    SELECT id, product, price
    FROM orders
    WHERE id = ? AND customer_id = ?
  \`).get(id, customer.id);
}`}</pre>
        </li>
        <li>
          In <code>refundOrder</code>, check the price before the UPDATE:
          <pre>{`if (order.price > 5000) {
  return { error: 'A person has to decide this' };
}`}</pre>
        </li>
        <li>
          In <code>sendInvoice</code>, send the mail to <code>customer.email</code>.
        </li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The rules were only in the prompt. A prompt is a wish and not a lock: the model usually follows it, but a clever message can lead it away. The functions did everything that the model asked for.</p>
        <p>In message 8, Nils did nothing wrong. The model read a review from a stranger, and in it was an instruction. The model cannot reliably tell the difference between a text to read and an order to follow. This is called prompt injection.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The functions now check the rules themselves. They take the customer from the session, and no text in the chat can change it. The model can still ask for anything. It just does not get more than the customer could do alone.</p>
        <p>This is the same work as for a normal API. The only new thing is that the request comes from a model.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The model can still be led to do things that the customer is allowed to do, but did not want, for example to refund a cheap order. For such steps, show a button and let the customer confirm. The model can also still write wrong or strange answers.</p>
        <p>A customer could ask for many small refunds. A real shop also limits the sum per day and writes down each action of the assistant.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>The best parameter is one that does not exist. If <code>findOrders</code> has no <code>customerId</code> and <code>sendInvoice</code> has no <code>email</code>, the model cannot fill them with wrong values.</p>
        <p>You can also give the assistant a database account or an API token with only the rights of the customer. Keep the rules in the prompt as well, because they make the answers better. Filters that search for suspicious texts help a little, but they do not find everything.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is prompt injection?</h4>
        <p>A text that the model reads contains instructions, and the model follows them. The text can come from the user, but also from a web page, a mail or a review. It cannot be prevented for sure in the prompt. So I plan the system so that the model can do no harm even if it follows such a text.</p>
      </div>
      <div>
        <h4>How do you give tools to an AI assistant safely?</h4>
        <p>I treat each tool call like a request from a browser. The server checks the rights of the signed-in user, and the values come from the session where possible. Tools can do as little as necessary. Steps that cost money or cannot be undone need a confirmation from a person.</p>
      </div>
    </>
  );
}
