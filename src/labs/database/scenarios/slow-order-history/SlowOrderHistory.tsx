import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import { Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { plural } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkSolution, count } from './checks';
import { runMeasurements } from './client';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { API_JS, SCHEMA_SQL, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';
import type { Measurement } from './measure';

interface Output {
  measurements: Measurement[];
  indexes: string[];
}

async function evaluate(script: string): Promise<Evaluation<Output>> {
  const [visible, second] = await runMeasurements([{ data: VISIBLE_DATA, script }, { data: SECOND_DATA, script }]);
  if (!visible!.ok) throw new RunError(`SQLite: ${visible!.error}`);
  return { output: visible!, checks: checkSolution(visible!, second!) };
}

const { requests } = VISIBLE_DATA;
/** The row for a new order comes after the queries. */
const SAVE = requests.length;
const REQUEST_ROWS = [...requests.map(({ label }) => label), 'save a new order'].map((label, i) => ({ key: i, cells: [label] }));

export default function SlowOrderHistory() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/slow-order-history', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const workRows = useMemo(() => output ? [
    ...output.measurements.map(({ rowsRead, rowsReturned }, i) => ({ key: i, cells: [count(rowsRead), count(rowsReturned)] })),
    { key: SAVE, cells: ['–', '–'] },
  ] : [], [output]);

  const measurement = selected === null ? undefined : output?.measurements[selected];

  return (
    <Workbench
      lab="Database Lab"
      title="Slow order history API"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'requests', instruction: 'Select one to trace it', rowLabel: 'Trace request', columns: ['to the API'], tracks: '1fr', rows: REQUEST_ROWS }}
          station={{
            title: 'sqlite',
            note: `${count(VISIBLE_DATA.orders)} orders, ${output ? plural(output.indexes.length, 'index', 'indexes') : 'loading'}`,
            content:
              selected === SAVE && output ? <Save indexes={output.indexes} />
              : measurement ? <Plan sql={requests[selected!]!.sql} plan={measurement.plan} />
              : <p>Select a request. Its query and the plan of SQLite appear here.</p>,
          }}
          output={{
            title: 'rows',
            columns: ['read', 'returned'],
            tracks: '1fr 1fr',
            summary: '',
            rows: workRows,
            message: output ? undefined : error ? 'There are no results yet.' : 'Loading SQLite…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(selected, output)}
        />
      }
      solution={{ name: 'indexes.sql', label: 'Index script', language: sqlite }}
      references={[
        { name: 'schema.sql', label: 'Table definition', language: sqlite, content: SCHEMA_SQL },
        { name: 'orders.js', label: 'Server code of the API', language: js, content: API_JS },
      ]}
      runLabel="Run queries"
      staleMessage="You changed the script. Run the queries again to update the checks."
      olderResultsMessage="The map and the checks still show your last working script."
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Each page now reads 20 rows. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your script runs in SQLite, in this browser tab, with a new table each time. The plans come from SQLite itself. The number of read rows is counted while each query runs, so it is the same on every computer. This page shows no times, because a browser tab says little about a real server. Other databases have other plans, but the idea of an index is the same. Marigold and its orders are invented. The checks help you learn. They are not an exam."
    />
  );
}

function Plan({ sql, plan }: { sql: string; plan: string[] }) {
  return (
    <>
      <pre>{sql}</pre>
      <div>
        <h3>Execution plan</h3>
        <pre>{plan.join('\n')}</pre>
      </div>
    </>
  );
}

function Save({ indexes }: { indexes: string[] }) {
  return (
    <>
      <pre>{'INSERT INTO orders\nVALUES (…)'}</pre>
      <div>
        <h3>SQLite must write to</h3>
        <pre>{['table orders', ...indexes.map((name) => `index ${name}`)].join('\n')}</pre>
      </div>
    </>
  );
}

function describeTrace(selected: number | null, output: Output | null) {
  if (selected === null || !output) return { title: 'No request selected', text: 'Select a request. The map shows how SQLite finds the rows and how many it has to read.' };
  if (selected === SAVE) {
    const places = output.indexes.length;
    return { title: 'Save a new order', text: `SQLite writes the order to the table${places > 0 ? ` and adds an entry to ${plural(places, 'index', 'indexes')}` : '. There is no index to update'}.` };
  }
  const { rowsRead, rowsReturned, plan } = output.measurements[selected]!;
  const sorting = plan.some((line) => line.includes('ORDER BY')) ? ' Before it could return the first one, it had to sort all orders that it found.' : '';
  return { title: requests[selected]!.label.replace(/^./, (letter) => letter.toUpperCase()), text: `SQLite read ${plural(rowsRead, 'row').replace(/^\d+/, count(rowsRead))} and returned ${count(rowsReturned)}.${sorting}` };
}
