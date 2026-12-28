import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { SqlCalls } from '../../../../platform/server/SqlCalls';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, isOwnField, readSteps, type Step } from './checks';
import * as content from './content';
import { AUTH_JS, createRequests, SCHEMA_SQL, SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, second) };
}

const REQUESTS = createRequests(VISIBLE_DATA);
const firstName = (userId: number) => VISIBLE_DATA.users.find(({ id }) => id === userId)!.name.split(' ')[0]!;
const REQUEST_ROWS = VISIBLE_DATA.updates.map(({ userId, body }, i) => ({ key: i + 1, cells: [i + 1, firstName(userId), Object.keys(body).join(', ')] }));

/** The request changed something that people must not change, or it did not do its job. */
const isWrong = ({ changed, allowed, answer }: Step) => changed.some(({ column }) => !isOwnField(column)) || (allowed && changed.length === 0) || (answer.status ?? 500) >= 500;

export default function ProfileUpdate() {
  return (
    <TraceScenario
      id="security/profile-update"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="People can only change what they are allowed to change. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab, and no request leaves it. Loft Seven and its members are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'profile.js', label: 'Server code for the profile', language: js }}
      references={[
        { name: 'auth.js', label: 'Who sent the request', language: js, content: AUTH_JS },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send requests"
      layout={{ cards: [33, 33, 22], gap: 6 }}
      steps={{ title: 'requests', instruction: 'Select one to trace it', rowLabel: 'Trace request', columns: ['', 'from', 'fields'], tracks: '2ch 5ch minmax(0, 1fr)', rows: REQUEST_ROWS }}
      station={{
        title: 'database',
        note: 'What the server sends to it',
        empty: 'Select a request. The SQL statement that it causes appears here.',
        show: (steps, i) => <SqlCalls calls={steps[i]!.answer.sql} />,
      }}
      results={{
        title: 'result',
        columns: ['status', 'changed'],
        tracks: '6ch minmax(0, 1fr)',
        row: (steps, i) => ({ cells: [steps[i]!.answer.status ?? 'none', steps[i]!.changed.map(({ column }) => column).join(', ') || 'nothing'], notice: isWrong(steps[i]!) }),
      }}
      trace={{
        empty: { title: 'No request selected', text: 'Select a request. The map shows which columns of the table it changes.' },
        describe: (steps, i) => {
          const { number, user, changed, answer } = steps[i]!;
          const name = user.name.split(' ')[0]!;
          const title = `Request ${number} from ${name}`;
          if (changed.length === 0) return { title, text: `It changed nothing. The answer has status ${answer.status ?? 'nothing'}.` };
          return { title, text: `${changed.map(({ column, who, before, after }) => `The ${column} of ${who.name.split(' ')[0]} was ${before === '' ? 'empty' : before} and is now ${after === '' ? 'empty' : after}.`).join(' ')}` };
        },
      }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a request on the map. Its text and the answer appear here.',
        show: (steps, i) => <HttpExchange host="loftseven.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}
