import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { list } from '../../../../platform/text';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, readSteps, type Step } from './checks';
import * as content from './content';
import { createRequests, poolSource, SCHEMA_SQL, SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, second) };
}

const { rooms, bookings, connections } = VISIBLE_DATA;
const REQUESTS = createRequests(VISIBLE_DATA);
const roomName = (roomId: number) => rooms.find(({ id }) => id === roomId)?.name ?? `room ${roomId}`;
const BOOKING_ROWS = bookings.map(({ roomId, night, guest }, i) => ({ key: i + 1, cells: [i + 1, guest, `${roomName(roomId)}, ${Number(night.slice(8))} July`] }));

export default function ConnectionPool() {
  return (
    <TraceScenario
      id="database/connection-pool"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Every request now gives its connection back. Here is why this matters."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The pool is a model of the one in the package pg for PostgreSQL. It has only two connections, so the problem appears after a few requests. A request without an answer ends here after a moment. In a real app, the guest waits until the browser gives up. Tidewater and its guests are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'bookings.js', label: 'Server code for bookings', language: js }}
      references={[
        { name: 'pool.js', label: 'The pool of connections', language: js, content: poolSource(connections) },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send bookings"
      layout={{ cards: [36, 32, 20], gap: 6 }}
      steps={{ title: 'bookings', instruction: 'Select one to trace it', rowLabel: 'Trace booking', columns: ['', 'guest', 'room and night'], tracks: '2ch 5ch minmax(0, 1fr)', rows: BOOKING_ROWS }}
      station={{
        title: 'pool',
        note: 'After this request',
        empty: 'Select a booking. The connections of the pool after this request appear here.',
        show: (steps, i) => <PoolState step={steps[i]!} />,
      }}
      results={{
        title: 'answers',
        columns: ['status'],
        tracks: '1fr',
        row: (steps, i) => ({ cells: [steps[i]!.answer.status ?? 'no answer'], notice: steps[i]!.answer.status === null }),
      }}
      trace={{ empty: { title: 'No booking selected', text: 'Select a booking. The map shows which connections are in use after it, and which answer the guest gets.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a booking on the map. Its request and the answer appear here.',
        show: (steps, i) => <HttpExchange host="tidewater.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function PoolState({ step: { holders, waiting } }: { step: Step }) {
  return (
    <>
      {Array.from({ length: connections }, (_, i) => (
        <div key={i}>
          <h3>Connection {i + 1}</h3>
          <pre>{holders[i] ? `in use by request ${holders[i]}` : 'free'}</pre>
        </div>
      ))}
      <div>
        <h3>Waiting</h3>
        <pre>{waiting.length > 0 ? `request ${list(waiting.map(String))}` : 'nobody'}</pre>
      </div>
    </>
  );
}

function describeTrace({ number, booking: { guest, roomId }, obstacle, answer, holders, waiting, saved }: Step) {
  const title = `Request ${number} from ${guest}`;
  if (waiting.includes(number)) return { title, text: 'No connection is free. The request waits, and the guest gets no answer.' };
  if (answer.status === null) return { title, text: 'The server never answered this request.' };
  const result = {
    room: `${roomName(roomId)[0]!.toUpperCase()}${roomName(roomId).slice(1)} does not exist`,
    taken: `${roomName(roomId)} is already taken for this night`,
    guest: 'The name of the guest is missing',
  };
  const outcome = saved ? 'The booking is saved' : obstacle ? `${result[obstacle]}, so the booking fails` : 'The booking is not saved';
  return { title, text: `${outcome}. The answer has status ${answer.status}. ${holders.includes(number) ? 'The request still holds a connection.' : 'The request holds no connection any more.'}` };
}
