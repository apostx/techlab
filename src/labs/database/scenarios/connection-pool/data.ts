import type { ServerRequest } from '../../../../platform/server/run';

export interface Booking {
  roomId: number;
  night: string;
  guest: string | null;
}

export interface DataSet {
  rooms: { id: number; name: string }[];
  /** The number of connections in the pool. */
  connections: number;
  bookings: Booking[];
}

const booking = (roomId: number, day: string, guest: string | null): Booking => ({ roomId, night: `2026-07-${day}`, guest });

export const VISIBLE_DATA: DataSet = {
  rooms: [
    { id: 1, name: 'Harbour' },
    { id: 2, name: 'Garden' },
    { id: 3, name: 'Attic' },
  ],
  connections: 2,
  bookings: [
    booking(1, '03', 'Ada'),
    booking(9, '03', 'Bo'),
    booking(2, '03', 'Cleo'),
    booking(1, '03', 'Dan'),
    booking(3, '03', 'Eva'),
    booking(2, '04', 'Finn'),
    booking(1, '04', 'Gita'),
  ],
};

/** Three failures of one kind in a row, and a booking that the database refuses for another reason. */
export const SECOND_DATA: DataSet = {
  rooms: [
    { id: 11, name: 'North' },
    { id: 12, name: 'South' },
  ],
  connections: 3,
  bookings: [
    booking(50, '10', 'Hugo'),
    booking(51, '10', 'Ines'),
    booking(52, '10', 'Jon'),
    booking(11, '10', 'Kaya'),
    booking(11, '10', 'Leo'),
    booking(12, '10', null),
    booking(11, '10', 'Mina'),
    booking(12, '10', 'Nils'),
    booking(11, '11', 'Olga'),
  ],
};

export const START_JS = `import { app } from './app.js';
import { pool } from './pool.js';

// Books a room for one night.
app.post('/bookings', async (req, res) => {
  const { roomId, night, guest } = req.body;
  const client = await pool.connect();

  const { rows: [room] } = await client.query(
    'SELECT id, name FROM rooms WHERE id = $1',
    [roomId],
  );
  if (!room) {
    return res.status(404).json({ error: 'There is no such room' });
  }

  await client.query(
    'INSERT INTO bookings (room_id, night, guest) VALUES ($1, $2, $3)',
    [room.id, night, guest],
  );

  client.release();
  res.status(201).json({ room: room.name, night });
});
`;

export const poolSource = (connections: number) => `import { Pool } from 'pg';

// The pool opens at most ${connections} connections to the database.
// pool.connect() waits until one of them is free.
export const pool = new Pool({ max: ${connections} });
`;

export const SCHEMA_SQL = `CREATE TABLE rooms (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE bookings (
  id      INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL
          REFERENCES rooms (id),
  night   TEXT NOT NULL,
  guest   TEXT NOT NULL,
  UNIQUE (room_id, night)
);`;

export const createRequests = ({ bookings }: DataSet): ServerRequest[] => bookings.map((body) => ({ method: 'POST', path: '/bookings', cookies: {}, body }));
