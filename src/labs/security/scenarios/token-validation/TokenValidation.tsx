import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { runServers } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { ServerRequest } from '../../../../platform/server/run';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkSolution, readAttempts, type Attempt } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { BOOKINGS_JS, configSource, SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { createRequests, JWT_JS, serverJob } from './job';
import { readToken, type TokenView } from './token';

interface Output {
  attempts: Attempt[];
  requests: ServerRequest[];
  tokens: (TokenView | null)[];
}

async function evaluate(code: string): Promise<Evaluation<Output>> {
  const requests = createRequests(VISIBLE_DATA);
  const [visible, second] = await runServers([serverJob(code, VISIBLE_DATA, requests), serverJob(code, SECOND_DATA, createRequests(SECOND_DATA))]);
  if (!visible!.ok) throw new RunError(visible!.error);
  const attempts = readAttempts(VISIBLE_DATA, visible!.answers);
  const tokens = requests.map((request) => readToken(request.headers?.Authorization, VISIBLE_DATA.key));
  return { output: { attempts, requests, tokens }, checks: checkSolution(attempts, second!) };
}

const REQUEST_ROWS = VISIBLE_DATA.cases.map(({ label }, i) => ({ key: i + 1, cells: [label] }));
const CONFIG_JS = configSource(VISIBLE_DATA);

export default function TokenValidation() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/token-validation', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const answerRows = useMemo(() => (output?.attempts ?? []).flatMap(({ answer, shown }, i) =>
    answer.status === null ? [] : [{ key: i + 1, cells: [answer.status, shown ? `bookings of ${shown.name}` : 'no bookings'], notice: !shown }],
  ), [output]);

  const index = selected === null ? -1 : selected - 1;
  const attempt = output?.attempts[index];
  const token = output?.tokens[index] ?? null;

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Incorrect token validation"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'requests', instruction: 'Select a request to trace it', rowLabel: 'Trace request', columns: ['token'], tracks: '1fr', rows: REQUEST_ROWS }}
          station={{
            title: 'token',
            note: 'What the request contains',
            content: !attempt ? <p>Select a request. The content of its token appears here.</p> : token ? <Token token={token} /> : <p>{attempt.test.text ? `The header contains the text “${attempt.test.text}”.` : 'The request has no Authorization header.'}</p>,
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
          trace={describeTrace(attempt, token)}
        />
      }
      solution={{ name: 'auth.js', label: 'Server code for tokens', language: js }}
      references={[
        { name: 'jwt.js', label: 'Functions for tokens', language: js, content: JWT_JS },
        { name: 'config.js', label: 'Settings of the server', language: js, content: CONFIG_JS },
        { name: 'bookings.js', label: 'Route for bookings', language: js, content: BOOKINGS_JS },
      ]}
      runLabel="Send requests"
      staleMessage="You changed the code. Send the requests again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        <Inspector title="Request and response as text" open>
          {attempt ? (
            <HttpExchange host="api.saltwick.example" request={output!.requests[index]!} answer={attempt.answer} />
          ) : (
            <p>Select a request on the map. Its text and the answer of the server appear here.</p>
          )}
        </Inspector>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'The server now trusts only its own tokens. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The server is a small model of a Node.js server with Express. It runs in this browser tab, and your code really runs there. The functions in jwt.js calculate real signatures with HMAC and SHA-256, but use a tested library in your own projects. Saltwick, its users and its key are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

function Token({ token }: { token: TokenView }) {
  return (
    <>
      <div>
        <h3>Header</h3>
        <pre>{JSON.stringify(token.header)}</pre>
      </div>
      <div>
        <h3>Payload</h3>
        <pre>{Object.entries(token.payload).map(([name, value]) => `${name}: ${name === 'iat' || name === 'exp' ? formatTime(Number(value)) : JSON.stringify(value)}`).join('\n')}</pre>
      </div>
      <div>
        <h3>Signature</h3>
        <p>{SIGNATURES[token.signature]}</p>
      </div>
    </>
  );
}

const SIGNATURES = {
  right: 'Fits the payload and the key of the server',
  wrong: 'Does not fit the payload and the key of the server',
  missing: 'Missing',
};

/** For example "Mon 3 June, 14:05 (in 7 hours)". */
function formatTime(seconds: number): string {
  const time = new Date(seconds * 1000).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const hours = Math.round((seconds * 1000 - Date.now()) / 3_600_000);
  const distance = Math.abs(hours) >= 48 ? `${Math.round(Math.abs(hours) / 24)} days` : `${Math.abs(hours)} hour${Math.abs(hours) === 1 ? '' : 's'}`;
  return `${time} (${hours === 0 ? 'now' : hours > 0 ? `in ${distance}` : `${distance} ago`})`;
}

function describeTrace(attempt: Attempt | undefined, token: TokenView | null) {
  if (!attempt) return { title: 'No request selected', text: 'Select a request. The map shows the token that it carries and what the server sends back.' };
  const { test, answer, shown } = attempt;
  const name = VISIBLE_DATA.users.find((user) => user.id === token?.payload.sub)?.name;
  const claim = name ? `The payload names the user ${String(token!.payload.sub)}, which is ${name}. ` : '';
  const sent = shown ? `The server sent the bookings of ${shown.name}.` : answer.status === null ? 'The server never sent an answer.' : `The server sent status ${answer.status} and no bookings.`;
  return { title: test.label, text: claim + sent };
}
