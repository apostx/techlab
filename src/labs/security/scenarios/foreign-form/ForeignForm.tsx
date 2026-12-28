import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, hasChanged, readSteps, siteName, type Step } from './checks';
import * as content from './content';
import { AUTH_JS, configSource, createRequests, SCHEMA_SQL, SECOND_DATA, serverJob, START_JS, VISIBLE_DATA, type Visit } from './data';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, second) };
}

const REQUESTS = createRequests(VISIBLE_DATA);
const describeWish = ({ action, value }: Visit) => (action === 'parcels' ? 'read list' : action === 'address' ? 'new address' : `hold ${value === '1' ? 'on' : 'off'}`);
const VISIT_ROWS = VISIBLE_DATA.visits.map((visit, i) => ({ key: i + 1, cells: [i + 1, visit.origin === 'null' ? 'hidden' : siteName(visit), describeWish(visit)] }));

export default function ForeignForm() {
  return (
    <TraceScenario
      id="security/foreign-form"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Other websites can no longer change the account. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The page writes the requests with the headers that a browser would add. No other website is opened, and no request leaves this tab. Parcelfox, its users and all other sites are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'account.js', label: 'Server code for the account', language: js }}
      references={[
        { name: 'config.js', label: 'Address of the app', language: js, content: configSource(VISIBLE_DATA) },
        { name: 'auth.js', label: 'Who sent the request', language: js, content: AUTH_JS },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send requests"
      layout={{ cards: [42, 26, 20], gap: 6 }}
      steps={{ title: 'requests', instruction: 'Select one to trace it', rowLabel: 'Trace request', columns: ['', 'sent by a page of', 'to'], tracks: '2ch minmax(0, 1fr) 11ch', rows: VISIT_ROWS }}
      station={{
        title: 'browser',
        note: 'What it adds to the request',
        empty: 'Select a request. The cookie and the headers that Mara’s browser sends appear here.',
        show: (_steps, i) => <Headers index={i} />,
      }}
      results={{
        title: 'account',
        columns: ['status', 'changed'],
        tracks: '6ch minmax(0, 1fr)',
        row: (steps, i) => {
          const step = steps[i]!;
          const refused = (step.answer.status ?? 500) >= 400;
          const isWrong = step.own || step.visit.action === 'parcels' ? refused : hasChanged(step) || !refused;
          return { cells: [step.answer.status ?? 'none', hasChanged(step) ? (step.visit.action === 'address' ? 'address' : describeWish(step.visit)) : 'nothing'], notice: isWrong };
        },
      }}
      trace={{ empty: { title: 'No request selected', text: 'Select a request. All of them come from Mara’s browser. The map shows which page sent it and what it changes.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a request on the map. Its text and the answer appear here.',
        show: (steps, i) => <HttpExchange host="parcelfox.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function Headers({ index }: { index: number }) {
  const { cookies, headers = {} } = REQUESTS[index]!;
  const shown = [['Cookie', `session=${cookies.session}`], ['Origin', headers.Origin ?? 'not sent'], ['Sec-Fetch-Site', headers['Sec-Fetch-Site']]];
  return shown.map(([name, value]) => (
    <div key={name}>
      <h3>{name}</h3>
      <pre>{value}</pre>
    </div>
  ));
}

function describeTrace(step: Step) {
  const { number, visit, answer, after } = step;
  const title = `Request ${number} from ${siteName(visit)}`;
  if (visit.action === 'parcels') return { title, text: answer.status === 200 ? 'The page shows the parcels of Mara. Nothing changed.' : `The page cannot show the parcels. The answer has status ${answer.status ?? 'nothing'}.` };
  if (!hasChanged(step)) return { title, text: `Nothing changed. The answer has status ${answer.status ?? 'nothing'}.` };
  return { title, text: visit.action === 'address' ? `Mara’s parcels now go to ${after.address}.` : after.on_hold ? 'Mara’s parcels now stay in the depot.' : 'The depot now delivers Mara’s parcels again.' };
}
