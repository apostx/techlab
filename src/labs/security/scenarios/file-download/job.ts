import type { ServerJob } from '../../../../platform/server/run';
import { createRequests, type DataSet } from './data';
import FS_JS from './fs.js?raw';
import PATH_JS from './path.js?raw';

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'download.js': solution, 'node:path': PATH_JS, 'node:fs': FS_JS, 'disk.js': `export const files = ${JSON.stringify(data.files)};` },
  entry: 'download.js',
  requests: createRequests(data),
});
