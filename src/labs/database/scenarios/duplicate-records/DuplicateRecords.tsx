import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import type { MapLayout } from '../../../../platform/components/mapLines';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { ResultTable } from '../../components/ResultTable';
import { runSql } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { euros } from '../../report';
import { checkSolution, readResult, type Delivery, type Payment } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { createJob, MESSAGES_JS, SCHEMA_SQL, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';

interface Output {
  deliveries: Delivery[];
  payments: Payment[];
  /** Result of the last query in the script. */
  result: QueryResult | null;
}

async function evaluate(script: string): Promise<Evaluation<Output>> {
  const [visible, second] = await runSql([createJob(script, VISIBLE_DATA), createJob(script, SECOND_DATA)]);
  const result = readResult(VISIBLE_DATA, visible!);
  if (!result.ok || !visible!.ok) throw new RunError(result.ok ? '' : result.error);
  return { output: { ...result, result: visible!.result }, checks: checkSolution(result, second!) };
}

const LAYOUT: MapLayout = { cards: [35, 33, 20], gap: 6 };
const MESSAGES = [...VISIBLE_DATA.before, ...VISIBLE_DATA.after];
const MESSAGE_ROWS = MESSAGES.map(({ provider, reference, order, amount }, i) => ({ key: i + 1, cells: [i + 1, provider, reference, order, amount.toFixed(2)] }));

/** Total of each order, in euros. Order 71, 73 and 76 are paid in parts. */
const TOTALS: Record<number, number> = { 71: 120, 72: 25, 73: 20, 74: 45, 75: 32.5, 76: 50 };

export default function DuplicateRecords() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/duplicate-records', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const rows = useMemo(() => (output?.deliveries ?? []).map(({ row, late }, i) => ({
    key: i + 1,
    cells: [row === null ? (late ? 'refused' : 'removed') : `saved, id ${row}`],
    notice: row === null,
  })), [output]);

  const delivery = selected === null ? undefined : output?.deliveries[selected - 1];

  return (
    <Workbench
      lab="Database Lab"
      title="Duplicate payment records"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          layout={LAYOUT}
          source={{ title: 'messages', instruction: 'Select one to trace it', rowLabel: 'Trace message', columns: ['', 'provider', 'reference', 'order', 'amount'], tracks: '2ch 8fr 9fr 5fr 6fr', rows: MESSAGE_ROWS }}
          station={{
            title: 'payments',
            note: `Messages ${VISIBLE_DATA.before.length + 1} to ${MESSAGES.length} arrive after your script`,
            content: delivery ? <Order number={delivery.message.order} payments={output!.payments} /> : <p>Select a message. The saved payments of its order appear here.</p>,
          }}
          output={{
            title: 'result',
            columns: ['at the end'],
            tracks: '1fr',
            summary: '',
            rows,
            message: output ? undefined : error ? 'There is no result yet.' : 'Loading SQLite…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(selected, delivery, output?.payments)}
        />
      }
      solution={{ name: 'payments.sql', label: 'Script for the table', language: sqlite }}
      references={[
        { name: 'schema.sql', label: 'Table definition', language: sqlite, content: SCHEMA_SQL },
        { name: 'messages.js', label: 'Server code for messages', language: js, content: MESSAGES_JS },
      ]}
      runLabel="Run script"
      staleMessage="You changed the script. Run it to update the checks."
      olderResultsMessage="The map and the checks still show your last working script."
      inspector={
        output?.result && (
          <Inspector title="Result of your last query" open>
            <ResultTable result={output.result} />
          </Inspector>
        )
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Each payment is saved once. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your script runs in SQLite, in this browser tab. Every run starts with the seven rows of the first messages. After your script, the page saves the other messages with the same INSERT as in messages.js. The server itself is not simulated here. Pine & Quill and all payments are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

const paid = (payments: Payment[], order: number) => payments.filter((payment) => payment.order === order).reduce((sum, payment) => sum + payment.amount, 0);

function Order({ number, payments }: { number: number; payments: Payment[] }) {
  const own = payments.filter((payment) => payment.order === number);
  const lines = own.map(({ id, provider, reference, amount }) => [`id ${id}`.padEnd(6), provider.padEnd(6), (reference ?? 'NULL').padEnd(6), amount.toFixed(2).padStart(7)].join('  '));
  return (
    <>
      <div>
        <h3>Rows for order {number}</h3>
        <pre>{lines.join('\n') || 'none'}</pre>
      </div>
      <div>
        <h3>Balance</h3>
        <pre>{`total ${euros(TOTALS[number]!)}, paid ${euros(paid(payments, number))}`}</pre>
      </div>
    </>
  );
}

function describeTrace(number: number | null, delivery: Delivery | undefined, payments: Payment[] | undefined) {
  if (!delivery) return { title: 'No message selected', text: 'Select a message. The map shows whether it has a row in the table at the end, and what this means for the order.' };
  const { message, late, repeated, row } = delivery;
  const origin = repeated ? 'It repeats an earlier message.' : message.reference ? 'It is the first message about this payment.' : 'It is a payment in cash, without a reference.';
  const effect = row === null
    ? late ? 'The database refused to save it.' : 'Your script removed its row.'
    : `Order ${message.order} has a total of ${euros(TOTALS[message.order]!)}, and the table shows ${euros(paid(payments!, message.order))} for it.`;
  return { title: `Message ${number}`, text: `${origin} ${effect}` };
}
