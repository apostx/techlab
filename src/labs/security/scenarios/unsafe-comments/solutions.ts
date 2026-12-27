import { START_JS } from './data';

const ENCODE = `const encode = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

`;

/** Encodes every value but accepts any address. */
export const ENCODES_ONLY = ENCODE + START_JS.replace('="${website}">${author}</a>`', '="${encode(website)}">${encode(author)}</a>`').replace(': author;', ': encode(author);').replace('${text}', '${encode(text)}');

/** Used by the unit tests and the browser tests. */
export const FIXED = ENCODES_ONLY.replace('const name = website\n', "const name = /^https?:\\/\\//i.test(website)\n");
