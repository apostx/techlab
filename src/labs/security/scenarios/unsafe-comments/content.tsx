import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['htmlParsing', 'eventAttribute', 'characterReference', 'urlScheme', 'untrustedInput'];

export const situation = (
  <>
    <p>Readers of the recipe site Butterbean can write a comment with their name, a website and a text. Milo wrote “You can replace &lt;milk&gt; with oat drink”, but the page shows “You can replace with oat drink”. A tester wrote a comment that opened a window in the browser of every reader.</p>
    <p>Change the server so that each comment looks exactly as its author typed it. The name still links to the website. No comment may add its own elements to the page or run code in it.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select the comment of Milo on the map, and then the one of Kim. The marked parts of the HTML are what the authors typed. Which character makes the browser read a part of the text as an element?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The browser cannot see which part of the HTML an author typed. Write the special characters <code>{'& < > " \''}</code> of every value as <Term id="characterReference">character references</Term>. This also applies to the name and to the address inside href.
        </p>
        <p>
          The address of Vic contains none of these characters. It starts with the <Term id="urlScheme">scheme</Term> javascript, and the browser runs the rest as code after a click. Create a link only for web addresses.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Add a function above renderComment. The character &amp; comes first. Otherwise, the function changes the &amp; in its own output again:
          <pre>{`const encode = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');`}</pre>
        </li>
        <li>
          Use it for all values in the HTML, such as <code>{'${encode(text)}'}</code>. The name appears in two places.
        </li>
        <li>
          Replace the condition <code>website</code> with a test for web addresses:
          <pre>{`const name =
  /^https?:\\/\\//i.test(website)
    ? …`}</pre>
        </li>
        <li>Load the comments again and read the checks.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>The server put the values of the authors directly into the HTML. The browser received one text and read every &lt; that is followed by a letter as the start of an element. It read &lt;milk&gt; as an unknown element and did not show it. It read &lt;script&gt; as a script.</p>
        <p>This problem is called cross-site scripting (XSS). The code of the author runs in the browser of every reader, as a part of the site. It can read the page and send requests with the session of the reader.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>The server now writes &lt; as <code>&amp;lt;</code>. The browser shows this as the character &lt; and starts no element. The quotation mark is written in the same way, so an address can no longer end the attribute href and add onmouseover.</p>
        <p>The rule for addresses covers the other case. An address that starts with <code>javascript:</code> is valid HTML, but a click on it runs code. The server lists what is allowed, so it also refuses other schemes, such as data.</p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>The function fits text between tags and attributes in quotation marks. It does not protect a value inside a script element, a style or an event attribute. These places have other rules, so do not put values from users there.</p>
        <p>Every other template needs the same care. One forgotten value is enough. A Content Security Policy is a second layer of protection: with this header, the server tells the browser which scripts it may run.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>Most template engines encode values for you, and React does it for every value in JSX. The problem comes back when you go around this, for example with dangerouslySetInnerHTML in React. In a browser script, textContent adds a value as text and innerHTML reads it as HTML.</p>
        <p>If authors may use some HTML, such as bold text, encoding is not enough. Then use a tested library that keeps only allowed elements, such as DOMPurify. It is hard to write such a filter without mistakes.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is cross-site scripting, and how do you prevent it?</h4>
        <p>A site shows input from one user in the page of another user, and the browser runs parts of it as code. I encode every value for the place where it appears, or use a framework that does this. I check the scheme of addresses, and I use a Content Security Policy as a second layer.</p>
      </div>
      <div>
        <h4>Why do you encode when you show a value, and not when you save it?</h4>
        <p>The right encoding depends on the place. A text in HTML, a value in JSON and a cell in a CSV file have different special characters. If the database keeps the original text, each output can encode it correctly. Text that is encoded too early appears as &amp;lt; in an email or in an app.</p>
      </div>
    </>
  );
}
