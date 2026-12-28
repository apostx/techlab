import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { SqlCalls } from '../../../../platform/server/SqlCalls';
import { list, plural } from '../../../../platform/text';
import type { Evaluation } from '../../../../platform/useScenario';
import { ResultTable } from '../../components/ResultTable';
import type { QueryResult } from '../../engine/run';
import { checkSolution, formatDay, MAX_QUERIES, readPages, type Page } from './checks';
import * as content from './content';
import { ordersOf, SCHEMA_SQL, SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';

async function evaluate(code: string): Promise<Evaluation<Page[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const pages = readPages(VISIBLE_DATA, answers);
  return { output: pages, checks: checkSolution(pages, second) };
}

const DAY_ROWS = VISIBLE_DATA.days.map((day, i) => ({ key: i + 1, cells: [formatDay(day), plural(ordersOf(VISIBLE_DATA, day).length, 'order')] }));

export default function QueryPerOrder() {
  return (
    <TraceScenario
      id="database/query-per-order"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Busy days now need as few queries as quiet ones. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab, so each query is fast here. The page counts the queries and does not measure any time. With a database on another computer, each query costs the way there and back. Petal & Post and its customers are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'orders.js', label: 'Server code for the page', language: js }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Open pages"
      steps={{ title: 'pages', instruction: 'Select a day to trace it', rowLabel: 'Trace day', columns: ['day', 'content'], tracks: '1fr 1fr', rows: DAY_ROWS }}
      layout={{ cards: [25, 45, 18], gap: 6 }}
      station={{
        title: 'database',
        note: 'What the server sends to it',
        empty: 'Select a day. The queries for its page appear here.',
        show: (pages, i) => <SqlCalls calls={pages[i]!.answer.sql} />,
      }}
      results={{ title: 'needed', columns: ['queries'], tracks: '1fr', row: (pages, i) => ({ cells: [plural(pages[i]!.answer.sql.length, 'query', 'queries')], notice: pages[i]!.answer.sql.length > MAX_QUERIES }) }}
      trace={{
        empty: { title: 'No day selected', text: 'Select a day. The map shows which queries the server sends for its page.' },
        describe: (pages, i) => {
          const { day, expected, answer, rows } = pages[i]!;
          return { title: `Page for ${formatDay(day)}`, text: `For ${plural(expected.length, 'order')}, the server sent ${plural(answer.sql.length, 'query', 'queries')} and got ${plural(rows, 'row')} back.` };
        },
      }}
      inspectors={[{
        title: 'The page for the staff',
        empty: 'Select a day on the map. The orders that the staff sees for it appear here.',
        show: (pages, i) => <StaffPage page={pages[i]!} />,
      }]}
    />
  );
}

function StaffPage({ page: { answer, orders } }: { page: Page }) {
  if (!orders) return <p>{answer.status === null ? 'The server did not answer.' : `The server answered with status ${answer.status} and no list.`}</p>;
  const rows = orders.map(({ id, customer, items }) => [id, customer, list((items ?? []).map(({ product, quantity }) => `${quantity} × ${product}`)) || 'no items']);
  const result: QueryResult = { columns: ['order', 'customer', 'items'], rows, truncated: false };
  return orders.length > 0 ? <ResultTable result={result} /> : <p>There are no orders on this day.</p>;
}
