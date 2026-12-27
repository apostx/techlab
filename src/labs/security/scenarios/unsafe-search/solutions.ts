import { START_JS } from './data';

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS.replace("'%${search}%'", '?').replace('.all()', '.all(`%${search}%`)');

/** Protects the data, but a search with an apostrophe finds nothing. */
export const REMOVES_APOSTROPHES = START_JS.replace('req.query.q;', `req.query.q.replaceAll("'", '');`);
