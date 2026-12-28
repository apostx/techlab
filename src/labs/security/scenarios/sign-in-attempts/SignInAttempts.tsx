import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, clock, readSteps, type Step } from './checks';
import * as content from './content';
import { createRequests, PASSWORDS_HELP, SCHEMA_SQL, SECOND_DATA, START_JS, toMinute, VISIBLE_DATA } from './data';
import { serverJob } from './job';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, second) };
}

const REQUESTS = createRequests(VISIBLE_DATA);
const ATTEMPT_ROWS = VISIBLE_DATA.attempts.map(({ minute, email, password }, i) => ({ key: i + 1, cells: [i + 1, clock(minute), email.split('@')[0]!, password] }));

/** The answer is not the one that the rules ask for. */
const isWrong = ({ answer: { status }, isRight, lockedUntil, failed }: Step) => (lockedUntil !== null ? status !== 429 : isRight ? status !== 200 : status !== 401 && !(status === 429 && failed === 2));

export default function SignInAttempts() {
  return (
    <TraceScenario
      id="security/sign-in-attempts"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Nobody can try one password after the other any more. Here is why."
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The clock of the server shows the times on the map. The model compares passwords with a fast function. A real server needs a slow one, such as scrypt or Argon2. Oak & Ember, all people and all passwords are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'login.js', label: 'Server code for the sign-in', language: js }}
      references={[
        { name: 'passwords.js', label: 'What the password function does', language: js, content: PASSWORDS_HELP },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send attempts"
      layout={{ cards: [40, 31, 17], gap: 6 }}
      steps={{ title: 'attempts', instruction: 'Select one to trace it', rowLabel: 'Trace attempt', columns: ['', 'time', 'account', 'password'], tracks: '2ch 5ch 7ch minmax(0, 1fr)', rows: ATTEMPT_ROWS }}
      station={{
        title: 'server',
        note: 'What it does and what it remembers',
        empty: 'Select an attempt. What the server compares and what the table says afterwards appear here.',
        show: (steps, i) => <Memory step={steps[i]!} />,
      }}
      results={{ title: 'answers', columns: ['status'], tracks: '1fr', row: (steps, i) => ({ cells: [steps[i]!.answer.status ?? 'no answer'], notice: isWrong(steps[i]!) }) }}
      trace={{ empty: { title: 'No attempt selected', text: 'Select an attempt. The map shows if the password is right, and how many wrong ones came before it.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select an attempt on the map. Its request and the answer appear here.',
        show: (steps, i) => <HttpExchange host="oakandember.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function Memory({ step: { attempt, answer, name, state } }: { step: Step }) {
  return (
    <>
      <div>
        <h3>Sent from</h3>
        <pre>{attempt.ip}</pre>
      </div>
      <div>
        <h3>Password</h3>
        <pre>{name === null ? 'there is no such account' : String(answer.notes.at(-1) ?? 'not compared')}</pre>
      </div>
      {state && (
        <div>
          <h3>Row of {name} afterwards</h3>
          <pre>{`failed_attempts: ${state.failed_attempts}\nlocked_until: ${state.locked_until === null ? 'NULL' : describeTime(Number(state.locked_until))}`}</pre>
        </div>
      )}
    </>
  );
}

/** Times on the day of the scenario are easier to read as a clock. */
function describeTime(time: number): string {
  const minute = toMinute(time);
  return minute >= 0 && minute < 24 * 60 ? clock(minute) : String(time);
}

function describeTrace({ number, attempt, name, isRight, failed, lockedUntil, answer }: Step) {
  const title = `Attempt ${number} at ${clock(attempt.minute)}`;
  const status = `The answer has status ${answer.status ?? 'nothing'}.`;
  if (name === null) return { title, text: `There is no account with this email. ${status}` };
  const password = `The password for ${name} is ${isRight ? 'right' : 'wrong'}.`;
  if (lockedUntil !== null) return { title, text: `${password} But after three wrong ones, the account must be locked until ${clock(lockedUntil)}. ${status}` };
  return { title, text: `${password} ${failed === 0 ? 'There was no wrong one directly before it.' : `Wrong ones directly before it: ${failed}.`} ${status}` };
}
