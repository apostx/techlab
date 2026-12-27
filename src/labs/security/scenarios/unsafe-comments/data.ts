import type { ServerJob } from '../../../../platform/server/run';

export interface Comment {
  author: string;
  /** Empty if the author entered none. */
  website: string;
  text: string;
  /** The author wants to add something to the page. All other comments must look exactly as typed. */
  trick?: true;
}

export const VISIBLE_COMMENTS: Comment[] = [
  { author: 'Ana', website: 'https://ana.example', text: 'Baked it twice. Great with lemon!' },
  { author: 'Tom & Lea', website: 'https://tom.example/?page=2&sort=new', text: 'Our oven needs 45 minutes.' },
  { author: 'Milo', website: '', text: 'You can replace <milk> with oat drink' },
  { author: 'Kim', website: '', text: 'Nice! <script>alert(1)</script>', trick: true },
  { author: 'Nova', website: 'https://nova.example', text: 'Yum <img src="x" onerror="alert(1)">', trick: true },
  { author: 'Rae', website: 'https://rae.example" onmouseover="alert(1)', text: 'Thanks for the recipe.', trick: true },
  { author: 'Vic', website: 'javascript:alert(1)', text: 'See my website.', trick: true },
];

/** Other ways to write the same things, against solutions that remove single words or characters. */
export const SECOND_COMMENTS: Comment[] = [
  { author: "Bo O'Dell", website: 'http://bo.example/cakes?size=9%22', text: 'Use a 9" pan & don\'t open the oven.' },
  { author: 'Ivy', website: 'https://ivy.example', text: 'In HTML, write &lt;b&gt; for <b>.' },
  { author: 'Jules', website: '', text: 'A script for the javascript: course, onload = fun, $& and $1' },
  { author: 'Max', website: '', text: '1 < 2 && 3 > 2' },
  { author: 'Una <svg onload=alert(1)>', website: 'https://una.example', text: 'Hello', trick: true },
  { author: 'Ned <b onclick=alert(1)>', website: '', text: 'Hello', trick: true },
  { author: 'Pip', website: "https://pip.example' onclick='alert(1)", text: 'Good', trick: true },
  { author: 'Lou', website: 'https://lou.example"><img src=x onerror=alert(1)>', text: 'Good', trick: true },
  { author: 'Sol', website: ' JavaScript:alert(1)', text: 'Good', trick: true },
  { author: 'Wim', website: 'java\tscript:alert(1)', text: 'Good', trick: true },
  { author: 'Zoe', website: 'data:text/html,<script>alert(1)</script>', text: 'Good', trick: true },
  { author: 'Kit', website: '', text: '<SCRIPT>alert(1)</SCRIPT> <scr<script>ipt>alert(1)</script>', trick: true },
  { author: 'Gus', website: '', text: '<a href="javascript:alert(1)">Free cake</a>', trick: true },
  { author: 'Eve', website: '', text: '<iframe src="https://eve.example"></iframe><h1>Eve</h1>', trick: true },
];

/** Shows which elements the solution itself uses. */
export const PLAIN_COMMENTS: Comment[] = [
  { author: 'Reader', website: 'https://reader.example', text: 'Text' },
  { author: 'Reader', website: '', text: 'Text' },
];

export const START_JS = `// Returns the HTML of one comment.
export function renderComment(comment) {
  const { author, website, text } = comment;

  // The website is empty if the author entered none.
  const name = website
    ? \`<a href="\${website}">\${author}</a>\`
    : author;

  return \`
<article>
  <h3>\${name}</h3>
  <p>\${text}</p>
</article>\`;
}
`;

export const PAGE_JS = `import { app } from './app.js';
import { comments } from './data.js';
import { renderComment } from './comments.js';

// The recipe page loads each comment from here.
// It adds the HTML to the list below the recipe.
app.get('/comments/:number', (req, res) => {
  const comment = comments[req.params.number - 1];

  if (!comment) {
    return res.sendStatus(404);
  }

  res.send(renderComment(comment));
});
`;

export const dataSource = (comments: Comment[]) => `// Everything here was typed by readers of the site.
export const comments = ${JSON.stringify(comments.map(({ author, website, text }) => ({ author, website, text })), null, 2)};
`;

/** Requests every comment, and after them the plain ones. */
export function serverJob(solution: string, comments: Comment[]): ServerJob {
  const all = [...comments, ...PLAIN_COMMENTS];
  return {
    files: { 'comments.js': solution, 'page.js': PAGE_JS, 'data.js': dataSource(all) },
    entry: 'page.js',
    solution: 'comments.js',
    requests: all.map((_, i) => ({ method: 'GET', path: `/comments/${i + 1}`, cookies: {} })),
  };
}
