import { Term } from '../../../../platform/components/Term';
import type { TermId } from '../../../../platform/glossary';
import type { Hint } from '../../../../platform/types';

export const TERMS: TermId[] = ['parentFolder', 'joinResolve', 'untrustedInput'];

export const situation = (
  <>
    <p>On the website of the small town Millbrook, people download forms and the minutes of the council. All public documents are in one folder and in the folders below it. Yesterday, somebody downloaded a file with a secret key of the server, and also a plan that is still a draft.</p>
    <p>Change the server code so that visitors can download everything in the folder <code>/srv/app/documents</code>, and nothing else on the server.</p>
  </>
);

export const HINTS: Hint[] = [
  {
    name: 'Clue',
    body: <p>Select request 5 on the map. The server puts the folder and the text of the visitor together. Which file does it open in the end?</p>,
  },
  {
    name: 'Direction',
    body: (
      <>
        <p>
          The part <Term id="parentFolder">..</Term> goes up one folder, and it can stand anywhere in the text. It is hard to remove it safely, because there are many ways to write such a path. And some public documents have two dots in their name.
        </p>
        <p>
          Look at the result and not at the text. Let <Term id="joinResolve">path.resolve</Term> find out the final path, and then check that it is inside the folder. Be careful with <code>documents-draft</code>: its name starts like the name of your folder.
        </p>
      </>
    ),
  },
  {
    name: 'Walkthrough',
    body: (
      <ol>
        <li>
          Find the final path:
          <pre>{`const file = path.resolve(
  FOLDER,
  req.query.file,
);`}</pre>
        </li>
        <li>
          Refuse it if it does not start with the folder and a slash:
          <pre>{`if (!file.startsWith(FOLDER + path.sep)) {
  return res.sendStatus(404);
}`}</pre>
        </li>
        <li>Do this before the server touches the file. The rest of the code stays as it is.</li>
        <li>Send the requests again. The first three must still work.</li>
      </ol>
    ),
  },
];

export function Explanation() {
  return (
    <>
      <div>
        <h3>What went wrong</h3>
        <p>
          The server trusted that the text is the name of a document. But a path can also leave the folder. <code>path.join</code> does not prevent this. It follows each <code>..</code> and returns a clean path to another place.
        </p>
        <p>The program can read all files that its user account can read, also its own keys and settings.</p>
      </div>
      <div>
        <h3>Why the fix works</h3>
        <p>
          <code>path.resolve</code> works out where the path really leads, whatever tricks are in the text. Only then does the code compare it with the folder. So there is one simple question: is the final path inside?
        </p>
        <p>
          The slash at the end is important. <code>/srv/app/documents-draft</code> also starts with <code>/srv/app/documents</code>, but it is another folder.
        </p>
      </div>
      <div>
        <h3>Limits of the fix</h3>
        <p>
          The check compares texts. If the folder contains a symbolic link to another place, the server follows it. If people can upload files there, get the real path with <code>fs.realpath</code> first.
        </p>
        <p>The fix does not help if a secret file is copied into the public folder. The key that was downloaded is known now, so it must be replaced. And the server should run with a user account that can read only what it needs.</p>
      </div>
      <div>
        <h3>Other ways to solve it</h3>
        <p>
          Express can do this for you. <code>express.static</code> and <code>res.sendFile</code> with the option <code>root</code> refuse paths that leave the folder. Use them if you can.
        </p>
        <p>You can also keep a table with an id, a title and a path for each document. The visitor sends only the id, so no text from outside ever becomes a path. This is the best way for files that belong to a person, because you can check the owner as well.</p>
      </div>
    </>
  );
}

export function InterviewRecap() {
  return (
    <>
      <div>
        <h4>What is path traversal?</h4>
        <p>A program uses text from a user as part of a file path. With parts such as .. the user reaches files outside the planned folder. I resolve the full path first and then check that it is inside the folder. Or I let users send an id and never a path.</p>
      </div>
      <div>
        <h4>Why not just remove ../ from the text?</h4>
        <p>After the removal, a new one can appear: ....// becomes ../ again. There are also absolute paths, encoded characters and the backslash on Windows. It is safer to look at the final path than to know every way to write a bad one.</p>
      </div>
    </>
  );
}
