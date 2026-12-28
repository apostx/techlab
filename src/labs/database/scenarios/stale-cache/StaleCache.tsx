import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { SqlCalls } from '../../../../platform/server/SqlCalls';
import { plural } from '../../../../platform/text';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, price, readSteps, seenPrice, time, type Step } from './checks';
import * as content from './content';
import { CACHE_HELP, createRequests, SCHEMA_SQL, SECOND_DATA, START_JS, VISIBLE_DATA, type Action } from './data';
import { serverJob } from './job';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, VISIBLE_DATA, second) };
}

const REQUESTS = createRequests(VISIBLE_DATA);
const nameOf = (id: number) => VISIBLE_DATA.products.find((product) => product.id === id)!.name;
const describeAction = ({ product, newPrice }: Action) => {
  if (product === undefined) return 'a visitor opens the list';
  return newPrice === undefined ? `a visitor opens ${nameOf(product)}` : `new price for ${nameOf(product)}`;
};
const ACTION_ROWS = VISIBLE_DATA.actions.map((action, i) => ({ key: i + 1, cells: [time(action.minute), describeAction(action)] }));

/** The products on the page whose price is not the one in the database. */
const oldPrices = (step: Step) =>
  step.products.filter(({ id, price: cents }) => {
    const seen = seenPrice(step, id);
    return seen !== undefined && seen !== cents;
  });

export default function StaleCache() {
  return (
    <TraceScenario
      id="database/stale-cache"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Visitors now see a new price at once. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The cache is a small model of a cache server such as Redis, and its functions have simpler names here. The clock of the server shows the times on the map, so ten minutes pass in a moment. Leaf & Loop and its prices are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'products.js', label: 'Server code for products', language: js }}
      references={[
        { name: 'cache.js', label: 'What the cache can do', language: js, content: CACHE_HELP },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send requests"
      layout={{ cards: [36, 32, 20], gap: 6 }}
      steps={{ title: 'requests', instruction: 'Select one to trace it', rowLabel: 'Trace request', columns: ['time', 'what happens'], tracks: '5ch minmax(0, 1fr)', rows: ACTION_ROWS }}
      station={{
        title: 'server',
        note: 'What it asks the cache and the database',
        empty: 'Select a request. What the server asked the cache and the database appears here.',
        show: (steps, i) => (
          <>
            <div>
              <h3>Cache</h3>
              <pre>{steps[i]!.answer.notes.join('\n') || 'nothing'}</pre>
            </div>
            <div>
              <h3>Database</h3>
              {steps[i]!.answer.sql.length > 0 ? <SqlCalls calls={steps[i]!.answer.sql} /> : <pre>nothing</pre>}
            </div>
          </>
        ),
      }}
      results={{
        title: 'answers',
        columns: ['prices'],
        tracks: '1fr',
        row: (steps, i) => {
          const { action, answer } = steps[i]!;
          if (answer.error || answer.status === null) return { cells: ['error'], notice: true };
          if (action.newPrice !== undefined) return { cells: ['saved'] };
          const old = oldPrices(steps[i]!).length;
          return { cells: [old > 0 ? plural(old, 'old price') : 'current'], notice: old > 0 };
        },
      }}
      trace={{ empty: { title: 'No request selected', text: 'Select a request. The map shows whether its answer comes from the cache or from the database.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a request on the map. Its text and the answer appear here.',
        show: (steps, i) => <HttpExchange host="leafandloop.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function describeTrace(step: Step) {
  const { number, action, answer } = step;
  const title = `Request ${number} at ${time(action.minute)}`;
  if (answer.error || answer.status === null) return { title, text: 'The server did not answer this request as planned.' };
  if (action.newPrice !== undefined) return { title, text: `The office set the price to ${price(action.newPrice)}. The database has saved it.` };
  const [old] = oldPrices(step);
  const from = `The answer comes from the ${answer.sql.length > 0 ? 'database' : 'cache'}.`;
  return { title, text: old ? `${from} It says ${price(seenPrice(step, old.id)!)} for ${old.name}, but the database has ${price(old.price)}.` : `${from} All prices in it are the ones from the database.` };
}
