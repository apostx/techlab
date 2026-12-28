import { START_JS } from './data';

const withQuery = (condition: string, sequence: string, values: string) =>
  START_JS
    .replace("  const page = Number(req.query.page);\n", "  const { lastTime = '9999', lastId = 0 } = req.query;\n")
    .replace("WHERE status = 'open'", `WHERE status = 'open'\n      AND ${condition}`)
    .replace('ORDER BY time DESC', `ORDER BY ${sequence}`)
    .replace('LIMIT ? OFFSET ?', 'LIMIT ?')
    .replace('PAGE_SIZE, (page - 1) * PAGE_SIZE', values);

/** Used by the unit tests and the browser tests. */
export const FIXED = withQuery('(time, id) < (?, ?)', 'time DESC, id DESC', 'lastTime, Number(lastId), PAGE_SIZE');

/** Continues after the last time, and so skips other orders with the same time. */
export const ONLY_TIME = withQuery('time < ?', 'time DESC', 'lastTime, PAGE_SIZE');
