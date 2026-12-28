import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { ServerRequest } from '../../../../platform/server/run';
import { list, plural } from '../../../../platform/text';
import type { Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkSolution, readSteps, type Step } from './checks';
import * as content from './content';
import { CHANGES_JS, SCHEMA_SQL, scroll, SECOND_DATA, START_JS, VISIBLE_DATA, type Event } from './data';

interface Output {
  steps: Step[];
  requests: ServerRequest[];
}

async function evaluate(code: string): Promise<Evaluation<Output>> {
  const [visible, second] = await Promise.all([scroll(runServersWithSqlite, code, VISIBLE_DATA), scroll(runServersWithSqlite, code, SECOND_DATA)]);
  if (!visible.outcome.ok) throw new RunError(visible.outcome.error);
  const steps = readSteps(VISIBLE_DATA, visible.outcome.answers);
  return { output: { steps, requests: visible.requests }, checks: checkSolution(VISIBLE_DATA, steps, second.outcome) };
}

const describeEvent = (event: Event, i: number) => {
  if (event === 'load') return `The app loads page ${VISIBLE_DATA.events.slice(0, i + 1).filter((other) => other === 'load').length}`;
  return 'arrives' in event ? `Order ${event.arrives.id} arrives` : `Order ${event.cancelled} is cancelled`;
};
const EVENT_ROWS = VISIBLE_DATA.events.map((event, i) => ({ key: i + 1, cells: [describeEvent(event, i)] }));

export default function MovingPages() {
  return (
    <TraceScenario
      id="database/moving-pages"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Each page now starts where the last one ended. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The page plays the app: it takes the last order from each answer and sends its time and id with the next request. The changes always happen at the same moments, so every run is the same. Copperline and its orders are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'orders.js', label: 'Server code for the list', language: js }}
      references={[
        { name: 'changes.js', label: 'Other routes for orders', language: js, content: CHANGES_JS },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Scroll through the list"
      layout={{ cards: [28, 34, 26], gap: 6 }}
      steps={{ title: 'one after the other', instruction: 'Select a step', rowLabel: 'Trace step', columns: ['what happens'], tracks: '1fr', rows: EVENT_ROWS }}
      station={{
        title: 'open orders',
        note: 'At this moment, the newest first',
        empty: 'Select a step. The open orders at this moment appear here, and the ones that the app received are marked.',
        show: ({ steps }, i) => <OpenOrders step={steps[i]!} />,
      }}
      results={{
        title: 'app',
        columns: ['receives the orders'],
        tracks: '1fr',
        row: ({ steps }, i) => {
          const { page, received, repeated } = steps[i]!;
          return page === null ? null : { cells: [received.map(({ id }) => id).join(', ') || 'nothing'], notice: received.length === 0 || repeated.length > 0 };
        },
      }}
      trace={{ empty: { title: 'No step selected', text: 'Select a step. The map shows the whole list at this moment, and which part of it the app received.' }, describe: ({ steps }, i) => describeTrace(steps, i) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a step on the map. Its request and the answer appear here.',
        show: ({ steps, requests }, i) => <HttpExchange host="warehouse.copperline.example" request={requests[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function OpenOrders({ step: { open, received } }: { step: Step }) {
  return (
    <pre>
      {open.map(({ id, time }, i) => {
        const line = `${String(i + 1).padStart(2)}. ${id}  ${time.slice(11)}`;
        return <span key={id}>{received.some((order) => order.id === id) ? <mark>{line}</mark> : line}{'\n'}</span>;
      })}
    </pre>
  );
}

function describeTrace(steps: Step[], i: number) {
  const { event, page, received, repeated, open } = steps[i]!;
  const title = describeEvent(event, i);
  if (page === null) return { title, text: `The list now has ${plural(open.length, 'open order')}. All orders below this one have another place.` };
  const seen = steps.slice(0, i).flatMap((step) => step.received);
  if (received.length === 0) return { title, text: 'The app received no orders.' };
  // Orders above the last received one that the app never got. New ones at the top do not count.
  const start = steps[0]!.received[0]?.time ?? '';
  const end = open.findIndex(({ id }) => id === received.at(-1)!.id);
  const skipped = open.slice(0, end).filter(({ id, time }) => time <= start && ![...seen, ...received].some((order) => order.id === id));
  const parts = [
    `The app received ${plural(received.length, 'order')}.`,
    repeated.length > 0 && `It already had ${list(repeated.map(({ id }) => String(id)))}.`,
    skipped.length > 0 && `Until now, ${list(skipped.map(({ id }) => String(id)))} ${skipped.length === 1 ? 'was' : 'were'} left out.`,
  ];
  return { title, text: parts.filter(Boolean).join(' ') };
}
