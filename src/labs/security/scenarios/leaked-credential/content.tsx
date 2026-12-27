import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['apiKey', 'revoke', 'environmentVariable', 'gitHistory', 'auditLog'];

export const situation = (
  <>
    <p>Fennel sells coffee subscriptions. On 7 June, its private repository was public for a few hours by mistake. The file config.json in it contains the key for the payment provider. Since then, the provider has reported refunds that nobody at Fennel started.</p>
    <p>A colleague wants to delete the key from the file. Change this plan so that the stranger loses all access. Customers must be able to pay after each step, and the accounting must keep its access.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the last step on the map. Look at the keys at the provider and at the key of the server. Then open provider.log: what did the address 198.51.100.77 do?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The stranger has a copy of the key, so a change to the file does not take it away. Only the provider can end the access: it has to <Term id="revoke">revoke</Term> the key. The stranger also used the key to create a second one.
        </p>
        <p>
          The server needs another key before you revoke its current one. Create a new key and give it to the server in a <Term id="environmentVariable">variable</Term>, so that it never enters the repository. In tools.js you find when the server reads this variable.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Start with the new key, before the commit:
          <pre>{`const key =
  provider.createKey('shop-new');
server.setVariable('PAYMENT_KEY',
  key.secret);
server.restart();`}</pre>
        </li>
        <li>
          The server now uses the new key. Revoke the leaked key and the key of the stranger:
          <pre>{`provider.revokeKey('key-1');
provider.revokeKey('key-3');`}</pre>
          Key-2 belongs to the accounting. The log shows only the office address for it.
        </li>
        <li>Keep the commit of your colleague as the last step. Run the plan and select each step on the map.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The key was a part of the code, so everyone with the code had the key. After the repository was public, the stranger could use it like the shop itself.</p>
        <p>Deleting the key from the file changes only the newest version. Git keeps the old ones, and the stranger already had a copy. The provider still accepted the key. The only effect was that the shop itself had no key and could not receive payments.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The provider accepts several keys at the same time. The server first gets a new key, and only then the old one ends. So there is no moment without a working key. This exchange is called rotation.</p>
        <p>The log showed that the stranger had created key-3. Without this step, the access would continue after the rotation. The new key is in a variable on the server and in no version of the repository.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The stranger already read the list of customers and started refunds. Rotation does not undo this. Fennel must check all actions in the log and stop wrong refunds. If personal data was read, the company may also have to inform the customers and the authorities.</p>
        <p>In real life, the stranger can act between your steps and create one more key. So read the log again after you revoked the keys.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>If a few minutes without payments are acceptable, revoke the leaked key first. This stops the stranger sooner. With large damage, this is often the better choice.</p>
        <p>To prevent the next case, store secrets in a secret manager, such as the one of your cloud provider, and give each service its own key with few rights. A scanner can refuse commits that contain keys. Some providers and GitHub search public code for known keys and report them.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>A key was committed to Git. What do you do?</h4>
        <p>I treat the key as stolen, even if the repository is private again. I create a new key, give it to the service through a variable or a secret manager, and then revoke the old key. After that, I read the log for actions of others, such as new keys or users. Cleaning the Git history comes last and does not replace the revocation.</p>
      </div>
      <div>
        <h4>How do you rotate a key without downtime?</h4>
        <p>Both keys must be valid for a short time. First, the new key is created and all services switch to it. The log then shows whether anyone still uses the old key. When nobody does, it is revoked. If this is automated, it can happen regularly.</p>
      </div>
    </>
  );
}
