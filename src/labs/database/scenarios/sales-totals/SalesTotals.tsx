import { useMemo, useState } from 'react';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { plural } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { JoinMap } from '../../components/JoinMap';
import type { Arrival } from '../../components/joinLines';
import { NotAReport, RESULT_TITLE } from '../../components/NotAReport';
import { ResultTable } from '../../components/ResultTable';
import { runSql } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { sqlite } from '../../../../platform/languages/sqlite';
import { cents, euros } from '../../report';
import { checkSolution, measureAddition, readReport, type Addition, type Report } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { SCHEMA_SQL, SECOND_DATA, setupScript, START_SQL, VISIBLE_DATA, withoutOrder, type Order } from './data';

/** A query without groups can return many rows. The map shows only the first ones. */
const SHOWN_ROWS = 10;

const ITEM_ROWS = VISIBLE_DATA.items.map(({ orderId, product, quantity }, i) => ({ key: i, owner: orderId, cells: [orderId, product, quantity] }));
const itemRowsOf = (order: Order) => ITEM_ROWS.filter((row) => row.owner === order.id).length;

interface Output {
  result: QueryResult | null;
  report: Report;
  /** What each order adds to the report, measured with a second run that leaves the order out. */
  additions: Map<number, Addition | null>;
}

async function evaluate(script: string): Promise<Evaluation<Output>> {
  const data = [VISIBLE_DATA, SECOND_DATA, ...VISIBLE_DATA.orders.map((order) => withoutOrder(VISIBLE_DATA, order.id))];
  const [visible, second, ...without] = await runSql(data.map((set) => ({ setup: setupScript(set), script })));
  if (!visible!.ok) throw new RunError(`SQLite: ${visible!.error}`);
  const report = readReport(visible!.result);
  const additions = new Map(VISIBLE_DATA.orders.map((order, i) => {
    const outcome = without[i]!;
    return [order.id, outcome.ok ? measureAddition(order, report, readReport(outcome.result)) : null];
  }));
  return { output: { result: visible!.result, report, additions }, checks: checkSolution(report, second!) };
}

export default function SalesTotals() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/sales-totals', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;
  const report = output?.report;
  const rows = report?.ok ? report.rows : [];

  const orderRows = useMemo(() => VISIBLE_DATA.orders.map((order) => {
    const group = rows.findIndex((row) => row.country === order.country);
    return {
      key: order.id,
      cells: [order.id, order.country, order.total.toFixed(2)],
      group: group < 0 ? null : group,
      arrival: arrivalOf(order, output?.additions.get(order.id)),
    };
  }), [output]);

  return (
    <Workbench
      lab="Database Lab"
      title="Incorrect sales totals"
      situation={situation}
      scenario={scenario}
      map={
        <JoinMap
          key={scenario.restarts}
          source={{ title: 'orders', instruction: 'Select an order to trace it', rowLabel: 'Trace order', columns: ['id', 'country', 'total'], tracks: '5fr 8fr 6fr', rows: orderRows }}
          parts={{ title: 'order_items', columns: ['order_id', 'product', 'quantity'], tracks: '8fr 12fr 8fr', rows: ITEM_ROWS }}
          output={{
            title: 'sales report',
            columns: ['country', 'orders', 'items', 'revenue'],
            tracks: '8fr 6fr 5fr 8fr',
            summary: report?.ok ? `${euros(rows.reduce((sum, row) => sum + (row.revenue ?? 0), 0))} in total` : '',
            rows: rows.slice(0, SHOWN_ROWS).map((row, i) => ({ key: i, cells: [row.country, row.orders, row.items, row.revenue?.toFixed(2) ?? null] })),
            message: !report ? (error ? 'There is no report yet.' : 'Loading SQLite…') : !report.ok ? <NotAReport problem={report.problem} /> : rows.length === 0 ? 'The report is empty.' : undefined,
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(VISIBLE_DATA.orders.find((order) => order.id === selected), output?.additions)}
        />
      }
      solution={{ name: 'sales_report.sql', label: 'Report query', language: sqlite }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Run query"
      staleMessage="You changed the query. Run it to update the checks."
      olderResultsMessage="The report and the checks still show your last working query."
      inspector={
        output?.result && (
          // A result that does not fit the map opens by itself.
          <Inspector key={String(output.report.ok)} title={RESULT_TITLE} open={!output.report.ok}>
            <ResultTable result={output.result} />
          </Inspector>
        )
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Every order counts once. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your queries run in SQLite, in this browser tab. Every run starts with new tables, so nothing you write can break the data. To measure what one order adds to the report, the page runs your query again without this order. Kestrel Outdoor and the payment provider are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

function arrivalOf(order: Order, addition: Addition | null | undefined): Arrival {
  if (!addition) return 'unknown';
  const amount = cents(addition.revenue);
  if (amount === 0) return 'nothing';
  if (amount === cents(order.total)) return 'once';
  return amount === cents(order.total) * itemRowsOf(order) ? 'each' : 'other';
}

function describeTrace(order: Order | undefined, additions: Output['additions'] | undefined) {
  if (!order) return { title: 'No order selected', text: 'Select an order in the orders table to follow it into the report.' };
  const addition = additions?.get(order.id);
  const facts = `The order has a total of ${euros(order.total)} and ${plural(itemRowsOf(order), 'row')} in order_items.`;
  const effect = addition ? ` In the report, it adds ${euros(addition.revenue)} to the revenue of ${order.country} and counts as ${plural(addition.orders, 'order')}.` : '';
  return { title: `Order ${order.id}`, text: facts + effect };
}
