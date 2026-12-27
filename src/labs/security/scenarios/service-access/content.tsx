import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['serviceIdentity', 'accessPolicy', 'policyDecision', 'wildcard'];

export const situation = (
  <>
    <p>On the photo site Larkspur, a small service makes a thumbnail of each uploaded photo. Last week, a wrong file name in its code deleted 200 original photos. In a review, the security team found that the service can also read all invoices and the key for payments.</p>
    <p>Change the access policy of the service. It must allow everything that the code of the service does, and deny all other requests.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the request that reads an original photo on the map, and then the one that reads an invoice. Which statement allows each of them? Then open thumbnails.js and look for the lines that use the cloud.</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The code uses four actions. Allow only these four, and remove the statement with the two <Term id="wildcard">wildcards</Term>. You do not have to deny the rest: a request that no statement fits is <Term id="policyDecision">denied</Term>.
        </p>
        <p>
          The service reads in one folder and writes in another. Put these two actions into separate statements, each with its own resource. If they share the resource <code>photos/*</code>, the service can still replace an original photo.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Replace the statement with one for the queue. Action can be a list:
          <pre>{`{
  "Effect": "Allow",
  "Action": [
    "queue:ReceiveMessage",
    "queue:DeleteMessage"
  ],
  "Resource": "uploads"
}`}</pre>
        </li>
        <li>
          Add a comma and a second statement. The slash before the star limits it to this folder:
          <pre>{`{
  "Effect": "Allow",
  "Action": "storage:GetObject",
  "Resource": "photos/originals/*"
}`}</pre>
        </li>
        <li>
          Add a third statement for <code>storage:PutObject</code> on <code>photos/thumbnails/*</code>.
        </li>
        <li>Test the policy and read the checks.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The policy allowed every action on every resource. Such a policy often comes from the first days of a project, because with it everything works at once. Nobody notices it later, because it causes no error.</p>
        <p>So a small mistake in the code could delete original photos. An attacker who takes over the service would also get the invoices and the payment key. The service never needed any of this.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The policy now lists the four actions that the code uses, and the folders in which it uses them. Every other request fits no statement and is denied. This also applies to services and files that Larkspur adds later.</p>
        <p>This rule is called least privilege: a program gets only the rights that it needs for its work. The wrong file name would still be a bug, but the cloud would now refuse to delete the photos.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The service can still read every original photo and replace every thumbnail. It needs this for its work. A policy limits the damage of a mistake, but it does not prevent the mistake.</p>
        <p>When the code changes, the policy has to change with it. Keep both in the same repository, so that a review sees them together. A denied request then shows up in a test and not in production.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>You can keep a wide Allow and add Deny statements for the dangerous actions. But then every action that you forget stays allowed. Deny is useful as an additional rule, for example that no service may delete invoices.</p>
        <p>In a large system, it is hard to read all rights from the code. Many clouds record which actions a service really used. AWS can create a first version of a policy from this. Check it by hand, because rare tasks may be missing.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What does least privilege mean, and how do you apply it?</h4>
        <p>Each person and each program gets only the rights that the task needs. I give every service its own identity. I read the needed actions from the code or from the access log, allow them for the exact resources, and leave the rest denied. I look at the rights again from time to time and remove those that nobody uses.</p>
      </div>
      <div>
        <h4>How does a cloud like AWS decide about a request?</h4>
        <p>At the start, every request is denied. If a statement with Allow fits the action and the resource, the request is allowed. If a statement with Deny also fits, it is denied, no matter how many others allow it. The order of the statements has no effect.</p>
      </div>
    </>
  );
}
