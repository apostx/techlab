import { START_JS } from './data';

const withVerify = (options: string) => START_JS
  .replace("import jwt from './jwt.js';", "import { SERVICE, TOKEN_KEY } from './config.js';\nimport jwt from './jwt.js';")
  .replace(/ {2}const claims[^]*?\n {2}\}\n/, `  let claims;

  try {
    claims = jwt.verify(token, TOKEN_KEY${options});
  } catch {
    return res.status(401).json({ error: 'Please sign in' });
  }
`);

/** Used by the unit tests and the browser tests. */
export const FIXED = withVerify(', { audience: SERVICE }');

/** Accepts tokens for every service. */
export const NO_AUDIENCE = withVerify('');
