import type { ServerJob } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import { createRequests, SCHEMA_SQL, type DataSet } from './data';
import CACHE_JS from './cache.js?raw';

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'products.js': solution, 'cache.js': CACHE_JS },
  entry: 'products.js',
  database: `${SCHEMA_SQL}\n${insertRows('products', data.products.map((row) => ({ ...row })))}`,
  requests: createRequests(data),
  inspect: { products: 'SELECT id, name, price FROM products ORDER BY id' },
});
