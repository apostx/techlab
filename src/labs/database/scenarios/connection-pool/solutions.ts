import { START_JS } from './data';

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS
  .replace(/ {2}const \{ rows: \[room\][\s\S]*?\n {2}\);\n\n {2}client\.release\(\);\n.*\n/, (body) => `  try {\n${body.replace('\n  client.release();', '').replace(/^(?=.)/gm, '  ')}  } finally {\n    client.release();\n  }\n`);

/** Gives the connection back for an unknown room, but not when the database refuses the booking. */
export const FORGETS_ERRORS = START_JS.replace('    return res.status(404)', '    client.release();\n    return res.status(404)');
