import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import type { MapLayout } from '../../../../platform/components/mapLines';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { Timeline } from '../../components/Timeline';
import { runTwoServers } from '../../engine/client';
import { checkSolution, findProblem, readRun, type Finished } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { createJob, SCHEMA_SQL, SECOND_RUNS, START_JS, toRequests, VISIBLE_RUNS } from './data';

async function evaluate(code: string): Promise<Evaluation<Finished[]>> {
  const [visible, second] = await runTwoServers([createJob(code, VISIBLE_RUNS), createJob(code, SECOND_RUNS)]);
  if (!visible!.ok) throw new RunError(visible!.error);
  const runs = visible!.cases.map(([result], i) => readRun(VISIBLE_RUNS[i]!, result!, `Run ${i + 1}`));
  return { output: runs, checks: checkSolution(runs, second!) };
}

const LAYOUT: MapLayout = { cards: [36, 37, 15], gap: 6 };
const NAMES = VISIBLE_RUNS[0]!.orders.map(({ customer }) => customer) as [string, string];
const RUN_ROWS = VISIBLE_RUNS.map(({ timing, stock, orders }, i) => ({ key: i + 1, cells: [i + 1, timing, Object.values(stock)[0], ...orders.map(({ quantity }) => quantity)] }));

export default function ConcurrentUpdates() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/concurrent-updates', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const rows = useMemo(() => (output ?? []).map((finished, i) => ({
    key: i + 1,
    cells: [finished.products[0]!.sold, finished.products[0]!.after],
    notice: findProblem(finished) !== null,
  })), [output]);

  const finished = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Database Lab"
      title="Concurrent updates"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          layout={LAYOUT}
          source={{ title: 'runs', instruction: 'Select one to trace it', rowLabel: 'Trace run', columns: ['', 'timing', 'stock', ...NAMES], tracks: '1ch minmax(0, 1fr) 5ch 3ch 3ch', rows: RUN_ROWS }}
          station={{
            title: 'database',
            note: 'Statements in the order in which they ran',
            content: finished ? <Timeline events={finished.timeline} names={NAMES} /> : <p>Ana’s order goes to one server, and Ben’s order to the other. Select a run to see the statements of both.</p>,
          }}
          output={{
            title: 'afterwards',
            columns: ['sold', 'left'],
            tracks: '1fr 1fr',
            summary: '',
            rows,
            message: output ? undefined : error ? 'There is no result yet.' : 'Starting the servers…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(finished)}
        />
      }
      solution={{ name: 'orders.js', label: 'Server code for orders', language: js }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Run orders"
      staleMessage="You changed the code. Run the orders again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        finished ? (
          finished.results.map(({ order, answer }, i) => (
            <Inspector key={order.customer} title={`Request and response of ${order.customer}`}>
              <HttpExchange host="shop.clay-ember.example" request={toRequests(finished.run)[i]!} answer={answer} />
            </Inspector>
          ))
        ) : (
          <Inspector title="Requests and responses as text">
            <p>Select a run on the map. Its two requests and the answers of the servers appear here.</p>
          </Inspector>
        )
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Both orders now see the real stock. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Both servers are small models of a Node.js server with Express and run in this browser tab. SQLite runs each statement. The servers do not really run at the same time: the page decides which one sends the next statement, so each run always has the same result. The locks between the two connections are also modeled. They follow the rules of SQLite in WAL mode, with a server that waits when the database is locked. Other databases have other rules. Clay & Ember and its customers are invented. The checks help you learn. They are not an exam."
    />
  );
}

function describeTrace(finished: Finished | undefined) {
  if (!finished) return { title: 'No run selected', text: 'Select a run. The map shows what the two servers did, and how many bowls are sold and left.' };
  const answers = finished.results.map(({ order, answer }) => `${order.customer} got ${answer.status === null ? 'no answer' : `status ${answer.status}`}`).join(', ');
  const { before, sold, after } = finished.products[0]!;
  return { title: finished.name, text: `${answers}. ${findProblem(finished) ?? `The shop had ${before}, sold ${sold}, and ${after} ${after === 1 ? 'is' : 'are'} left.`}` };
}
