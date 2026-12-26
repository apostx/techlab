import { useMemo, useState } from 'react';
import { TraceMap } from '../../../../platform/components/TraceMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { ResultTable } from '../../components/ResultTable';
import { runSql } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { sqlite } from '../../language';
import { checkSolution, euros, readReport, type ReportRow } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { inWeek, SCHEMA_SQL, SECOND_DATA, setupScript, START_SQL, VISIBLE_DATA } from './data';

const SOURCE_ROWS = VISIBLE_DATA.orders.map((order) => ({
  key: order.id,
  ref: order.customerId,
  cells: [order.id, order.customerId, order.placedOn, order.total.toFixed(2)],
}));
const LOOKUP_ROWS = VISIBLE_DATA.customers.map((customer) => ({ key: customer.id, cells: [customer.id, customer.name] }));

async function evaluate(script: string): Promise<Evaluation<QueryResult | null>> {
  const [visible, second] = await runSql([VISIBLE_DATA, SECOND_DATA].map((data) => ({ setup: setupScript(data), script })));
  if (!visible!.ok) throw new RunError(`SQLite: ${visible!.error}`);
  return { output: visible!.result, checks: checkSolution(visible!.result, second!) };
}

export default function MissingOrders() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/missing-orders', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, checks, error } = scenario;

  const report = useMemo(() => (checks.length > 0 ? readReport(output) : null), [output, checks]);
  const reportRows = useMemo(() => groupById(report?.ok ? report.rows : []), [report]);

  return (
    <Workbench
      lab="Database Lab"
      title="Missing orders in a report"
      situation={situation}
      scenario={scenario}
      map={
        <TraceMap
          key={scenario.restarts}
          source={{ title: 'orders', instruction: 'Select an order to trace it', rowLabel: 'Trace order', columns: ['id', 'customer_id', 'placed_on', 'total'], tracks: '4fr 11fr 10fr 6fr', rows: SOURCE_ROWS }}
          lookup={{ title: 'customers', columns: ['id', 'name'], tracks: '1fr 4fr', rows: LOOKUP_ROWS }}
          output={{
            title: 'weekly report',
            columns: ['id', 'customer', 'total'],
            tracks: '3fr 7fr 4fr',
            summary: report?.ok ? `${report.rows.length} rows, ${euros(report.rows.reduce((sum, row) => sum + (row.total ?? 0), 0))}` : '',
            rows: reportRows,
            message: !report ? (error ? 'There is no report yet.' : 'Loading SQLite…') : !report.ok ? <NotAReport problem={report.problem} /> : report.rows.length === 0 ? 'The report is empty.' : undefined,
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(selected, report?.ok ? report.rows : null)}
        />
      }
      solution={{ name: 'weekly_report.sql', label: 'Report query', language: sqlite }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Run query"
      staleMessage="You changed the query. Run it to update the checks."
      olderResultsMessage="The report and the checks still show your last working query."
      inspector={
        output && (
          // A result that does not fit the map opens by itself.
          <Inspector key={String(report?.ok)} title="Query result as a table" open={!report?.ok}>
            <ResultTable result={output} />
          </Inspector>
        )
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'The report is complete. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your queries run in SQLite, in this browser tab. Every run starts with new tables, so nothing you write can break the data. Kestrel Outdoor, its customers and the payment provider are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

function NotAReport({ problem }: { problem: string }) {
  return (
    <>
      <p>{problem}</p>
      <p>You find the full result under the query.</p>
    </>
  );
}

/** One map row for each order id. A repeated id shows how often it occurs. */
function groupById(rows: ReportRow[]) {
  const groups = new Map<number, ReportRow[]>();
  for (const row of rows) groups.set(row.id, [...(groups.get(row.id) ?? []), row]);
  return [...groups].map(([id, group]) => {
    const { customer, total } = group[0]!;
    return { key: id, cells: [group.length > 1 ? `${id} ×${group.length}` : id, customer, total?.toFixed(2) ?? null] };
  });
}

function describeTrace(id: number | null, rows: ReportRow[] | null) {
  const order = VISIBLE_DATA.orders.find((candidate) => candidate.id === id);
  if (!order) return { title: 'No order selected', text: 'Select an order in the orders table to follow it into the report.' };
  const customer = VISIBLE_DATA.customers.find((candidate) => candidate.id === order.customerId);
  const link = customer ? `customer_id ${customer.id} points to ${customer.name}.` : 'customer_id is NULL, so the order points to no customer.';
  const matches = rows?.filter((row) => row.id === id) ?? [];
  const outcome =
    rows === null ? '' // The last query returned something else than a report.
    : matches.length > 1 ? `The order is in the report ${matches.length} times.`
    : matches.length === 1 ? (matches[0]!.customer?.trim() ? `The report shows “${matches[0]!.customer}”.` : 'The order is in the report, but without a customer name.')
    : inWeek(order) ? 'The order is not in the report.'
    : 'The order was placed in another week, so it does not belong in the report.';
  return { title: `Order ${order.id}`, text: `${link} ${outcome}`.trim() };
}
