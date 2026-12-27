import { useMemo, useState } from 'react';
import { Marked } from '../../../../platform/components/Marked';
import { StationMap } from '../../../../platform/components/StationMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import type { SqlCall } from '../../../../platform/server/run';
import { dedent } from '../../../../platform/sql';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkSolution, readSearches, type Search } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { SCHEMA_SQL, SECOND_DATA, searchPath, serverJob, START_JS, VISIBLE_DATA } from './data';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

async function evaluate(code: string): Promise<Evaluation<Search[]>> {
  const [visible, second] = await runServersWithSqlite([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new RunError(visible!.error);
  const searches = readSearches(VISIBLE_DATA, visible!.answers);
  return { output: searches, checks: checkSolution(searches, second!) };
}

const SEARCH_ROWS = VISIBLE_DATA.searches.map((text, i) => ({ key: i + 1, cells: [text || <i>empty text</i>] }));

export default function UnsafeSearch() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/unsafe-search', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const answerRows = useMemo(() => (output ?? []).flatMap((search, i) => {
    if (search.answer.status === null) return [];
    const found = describeContent(search);
    return [{ key: i + 1, cells: [search.answer.status, found || (search.answer.error ? 'error' : 'nothing found')], notice: !found }];
  }), [output]);

  const search = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Unsafe database search"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'searches', instruction: 'Select a search to trace it', rowLabel: 'Trace search', columns: ['text in the search box'], tracks: '1fr', rows: SEARCH_ROWS }}
          station={{
            title: 'database',
            note: 'What the server sends to it',
            content: search ? search.answer.sql.length > 0 ? search.answer.sql.map((call, i) => <Statement key={i} call={call} input={search.text} />) : <p>The server sent no statement for this search.</p> : <p>Select a search. The SQL statement for it appears here.</p>,
          }}
          output={{
            title: 'answers',
            columns: ['status', 'content'],
            tracks: '7ch minmax(0, 1fr)',
            summary: '',
            rows: answerRows,
            message: output ? undefined : error ? 'There are no answers yet.' : 'Starting the server…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(search)}
        />
      }
      solution={{ name: 'search.js', label: 'Server code for the search', language: js }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Send searches"
      staleMessage="You changed the code. Send the searches again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        <Inspector title="Request and response as text" open>
          {search ? (
            <HttpExchange host="shop.tidewater.example" request={{ method: 'GET', path: searchPath(search.text), cookies: {} }} answer={search.answer} />
          ) : (
            <p>Select a search on the map. Its request and the answer of the server appear here.</p>
          )}
        </Inspector>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Every search text is now only a text. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. Your code really runs there, but it cannot reach the network, this page or your saved progress. Tidewater, its products and its customers are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

/** One statement, with the input of the visitor marked wherever it appears. */
function Statement({ call, input }: { call: SqlCall; input: string }) {
  const sql = dedent(call.sql);
  const escaped = input.replaceAll("'", "''");
  const values = Object.values(call.values).map(String);
  return (
    <>
      <pre><Marked text={sql} part={sql.includes(input) ? input : escaped} /></pre>
      {values.length > 0 && (
        <div>
          <h3>{values.length === 1 ? 'Value, sent apart from the statement' : 'Values, sent apart from the statement'}</h3>
          {values.map((value, i) => <pre key={i}><Marked text={value} part={input} /></pre>)}
        </div>
      )}
    </>
  );
}

function describeContent({ products, unpublished, customers }: Search): string {
  const all = products.length + unpublished.length;
  const parts = [all > 0 && plural(all, 'product'), unpublished.length > 0 && `${unpublished.length} hidden`, customers.length > 0 && plural(customers.length, 'customer')];
  return parts.filter(Boolean).join(', ');
}

function describeTrace(search: Search | undefined) {
  if (!search) return { title: 'No search selected', text: 'Select a search. The map shows what the server sends to the database for it, and what the visitor receives.' };
  const { text, answer } = search;
  const title = text ? `Search for “${text}”` : 'Search with an empty text';
  const last = answer.sql.at(-1);
  const result = !last ? 'The server did not ask the database.' : last.error ? `The database did not run the statement: ${last.error}.` : `The database returned ${plural(last.rows, 'row')}.`;
  const content = describeContent(search);
  const sent = answer.status === null ? 'The visitor never received an answer.' : content ? `The visitor received ${content.replace(/, (\d+) hidden/, ' ($1 of them not published)')}.` : `The visitor received status ${answer.status} and no data.`;
  return { title, text: `${result} ${sent}` };
}
