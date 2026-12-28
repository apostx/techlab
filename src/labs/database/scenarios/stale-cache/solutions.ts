import { START_JS } from './data';

const afterChange = (code: string) => START_JS.replace('  res.sendStatus(204);', `${code}\n  res.sendStatus(204);`);

/** Used by the unit tests and the browser tests. */
export const FIXED = afterChange("  await cache.delete(`product:${req.params.id}`, 'products');");

/** Forgets that the list contains the price as well. */
export const FORGETS_LIST = afterChange('  await cache.delete(`product:${req.params.id}`);');
