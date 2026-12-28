import { START_JS } from './data';

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS.replace('app.use(requireUser);\n', `app.use(requireUser);

app.use((req, res, next) => {
  const isChange = req.method !== 'GET';
  if (isChange && req.get('Origin') !== APP_ORIGIN) {
    return res.sendStatus(403);
  }
  next();
});
`);

/** Looks only at the start of the address. */
export const STARTS_WITH = FIXED.replace("req.get('Origin') !== APP_ORIGIN", "!req.get('Origin').startsWith(APP_ORIGIN)");

export const FETCH_SITE = FIXED.replace("req.get('Origin') !== APP_ORIGIN", "req.get('Sec-Fetch-Site') !== 'same-origin'");
