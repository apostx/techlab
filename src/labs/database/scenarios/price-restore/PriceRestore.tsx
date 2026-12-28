import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { sqlite } from '../../../../platform/languages/sqlite';
import type { Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { ResultTable } from '../../components/ResultTable';
import { runSql } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { checkSolution, clock, price, readResult, type Case, type Restored } from './checks';
import * as content from './content';
import { createJob, SCHEMA_SQL, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';

async function evaluate(script: string): Promise<Evaluation<Restored>> {
  const [visible, second] = await runSql([createJob(script, VISIBLE_DATA), createJob(script, SECOND_DATA)]);
  const result = readResult(VISIBLE_DATA, visible!);
  if (!result.ok) throw new RunError(result.error);
  return { output: result, checks: checkSolution(result, second!) };
}

const PRODUCT_ROWS = VISIBLE_DATA.products.map(({ name, price: cents, stock }, i) => ({ key: i + 1, cells: [name, price(cents), stock] }));

export default function PriceRestore() {
  return (
    <TraceScenario
      id="database/price-restore"
      start={START_SQL}
      evaluate={evaluate}
      content={content}
      explanationTitle="The prices are right again, and nothing else is lost. Here is why."
      note="Your script runs in SQLite, in this browser tab. Every run starts with the damaged table, so you can try as often as you like. In a real shop, test the script on a copy first. The backup is a table in the same database here. Usually it is a file that you first restore into a second database. Spoke & Chain and its products are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'restore.sql', label: 'Script that restores the prices', language: sqlite }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Run script"
      layout={{ cards: [35, 31, 22], gap: 6 }}
      steps={{ title: 'damaged table', instruction: 'Select a product to trace it', rowLabel: 'Trace product', columns: ['product', 'price', 'stock'], tracks: 'minmax(0, 1fr) 7ch 5ch', rows: PRODUCT_ROWS }}
      station={{
        title: 'known prices',
        note: 'In the backup and in the log',
        empty: 'Select a product. Its price in the backup and its price changes in the app appear here.',
        show: ({ cases }, i) => <KnownPrices found={cases[i]!} />,
      }}
      results={{
        title: 'after the script',
        columns: ['price', 'stock'],
        tracks: 'minmax(0, 1fr) 5ch',
        row: ({ cases }, i) => {
          const { before, after, rightPrice } = cases[i]!;
          return after ? { cells: [price(after.price), after.stock], notice: after.price !== rightPrice || after.stock !== before.stock || after.name !== before.name } : { cells: ['gone', '–'], notice: true };
        },
      }}
      trace={{ empty: { title: 'No product selected', text: 'Select a product. The map shows which prices the backup and the log have for it, and what your script made of it.' }, describe: ({ cases }, i) => describeTrace(cases[i]!) }}
      overview={{ title: 'Table products after your script', show: (output) => <ResultTable result={toTable(output)} /> }}
    />
  );
}

function KnownPrices({ found: { backup, log } }: { found: Case }) {
  return (
    <>
      <div>
        <h3>Backup from 02:00</h3>
        <pre>{backup ? `${price(backup.price)}\n${backup.stock} in stock` : 'not there'}</pre>
      </div>
      <div>
        <h3>Set in the app</h3>
        <pre>{log.map((entry) => `${price(entry.price)}  ${entry.changed_at < '2026-04-14' ? 'yesterday' : 'today'}, ${clock(entry)}`).join('\n') || 'no change'}</pre>
      </div>
    </>
  );
}

function toTable({ cases, extra }: Restored): QueryResult {
  const rows = [...cases.flatMap(({ after }) => (after ? [after] : [])), ...extra].sort((a, b) => a.id - b.id);
  return { columns: ['id', 'name', 'price', 'stock'], rows: rows.map(({ id, name, price: cents, stock }) => [id, name, cents, stock]), truncated: false };
}

function describeTrace({ before, after, rightPrice, backup, log }: Case) {
  const title = before.name;
  if (!after) return { title, text: 'The shop sold this product before the script. Now it is gone.' };
  const parts = [
    after.price === rightPrice ? `The price is ${price(after.price)}, as it should be.` : `The price is ${price(after.price)}. ${log.length > 0 ? `In the app, it was set to ${price(log.at(-1)!.price)} at ${clock(log.at(-1)!)}.` : `In the backup, it was ${price(backup!.price)}.`}`,
    after.stock !== before.stock && `The stock went from ${before.stock} to ${after.stock}, although nobody bought or returned anything.`,
    after.name !== before.name && `The product is now called ${after.name}.`,
  ];
  return { title, text: parts.filter(Boolean).join(' ') };
}
