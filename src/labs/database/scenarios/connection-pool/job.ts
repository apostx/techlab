import type { ServerJob } from '../../../../platform/server/run';
import { insertRows } from '../../../../platform/sql';
import { createRequests, poolSource, SCHEMA_SQL, type DataSet } from './data';
import PG_JS from './pg.js?raw';

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: { 'bookings.js': solution, 'pool.js': poolSource(data.connections), pg: PG_JS },
  entry: 'bookings.js',
  database: `${SCHEMA_SQL}\n${insertRows('rooms', data.rooms)}`,
  requests: createRequests(data),
  inspect: { bookings: 'SELECT room_id, night, guest FROM bookings ORDER BY id' },
});
