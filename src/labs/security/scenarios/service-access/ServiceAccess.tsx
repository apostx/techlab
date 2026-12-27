import { useMemo, useState } from 'react';
import type { MapLayout } from '../../../../platform/components/mapLines';
import { TraceMap } from '../../../../platform/components/TraceMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkPolicy } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { ACTIONS_TXT, SERVICE_JS, START_JSON, VISIBLE_REQUESTS } from './data';
import { decide, fits, parsePolicy, PolicyError, type AccessRequest, type Decision, type Statement } from './policy';

interface Output {
  statements: Statement[];
  decisions: Decision[];
}

async function evaluate(source: string): Promise<Evaluation<Output>> {
  try {
    const statements = parsePolicy(source);
    return { output: { statements, decisions: VISIBLE_REQUESTS.map((request) => decide(statements, request)) }, checks: checkPolicy(statements) };
  } catch (error) {
    throw error instanceof PolicyError ? new RunError(error.message) : error;
  }
}

const LAYOUT: MapLayout = { cards: [43, 28, 15], gap: 7 };

/** For example "storage:GetObject" or "queue:ReceiveMessage +1". */
const shorten = ([first, ...rest]: string[]) => (rest.length > 0 ? `${first} +${rest.length}` : first);

export default function ServiceAccess() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/service-access', start: START_JSON, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const requestRows = useMemo(() => VISIBLE_REQUESTS.map(({ action, resource }, i) => ({
    key: i,
    cells: [action, resource],
    ref: output?.decisions[i]!.statement ?? null,
  })), [output]);

  const request = selected === null ? undefined : VISIBLE_REQUESTS[selected];

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Overly permissive service access"
      situation={situation}
      scenario={scenario}
      map={
        <TraceMap
          key={scenario.restarts}
          layout={LAYOUT}
          source={{ title: 'requests', instruction: 'Select a request to trace it', rowLabel: 'Trace request', columns: ['action', 'resource'], tracks: '10fr 12fr', rows: requestRows }}
          lookup={{ title: 'statements', columns: ['effect', 'action'], tracks: '6ch minmax(0, 1fr)', rows: (output?.statements ?? []).map(({ effect, actions }, i) => ({ key: i, cells: [effect, shorten(actions)] })) }}
          output={{
            title: 'decision',
            columns: ['request is'],
            tracks: '1fr',
            summary: '',
            rows: (output?.decisions ?? []).map(({ allowed }, i) => ({ key: i, cells: [allowed ? 'allowed' : 'denied'], notice: !allowed })),
            message: output ? undefined : error ? 'There are no decisions yet.' : 'Loading…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(request, selected === null ? undefined : output?.decisions[selected])}
        />
      }
      solution={{ name: 'policy.json', label: 'Access policy', language: js }}
      references={[
        { name: 'thumbnails.js', label: 'Code of the service', language: js, content: SERVICE_JS },
        { name: 'actions.txt', label: 'List of actions', content: ACTIONS_TXT },
      ]}
      runLabel="Test the policy"
      staleMessage="You changed the policy. Test it to update the checks."
      olderResultsMessage="The map and the checks still show your last valid policy."
      inspector={
        <Inspector title="Decision step by step" open>
          {request && output ? <pre>{explainDecision(output.statements, request)}</pre> : <p>Select a request on the map. The comparison with each statement appears here.</p>}
        </Inspector>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'The service can do its work and nothing else. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="No cloud is connected to this page. A small program in this browser tab reads your policy and decides about the requests by the main rules of AWS IAM. The names of actions and resources are shorter than in AWS, and conditions, users and roles are left out. Larkspur and its files are invented. The checks help you learn. They are not an exam."
    />
  );
}

function explainDecision(statements: Statement[], request: AccessRequest): string {
  const lines = statements.map((statement, i) => {
    const found = fits(statement, request);
    const line = (name: string, pattern: string | undefined) => `  ${name.padEnd(9)} ${pattern === undefined ? 'does not fit' : `fits ${pattern}`}`;
    return [`Statement ${i + 1}, ${statement.effect}`, line('Action', found.action), line('Resource', found.resource)].join('\n');
  });
  const { allowed, statement } = decide(statements, request);
  const reason = statement === null ? 'No statement fits, so the request is denied.' : `Statement ${statement + 1} ${allowed ? 'allows' : 'denies'} the request.`;
  return [`${request.action}\n${request.resource}`, ...lines, reason].join('\n\n');
}

function describeTrace(request: AccessRequest | undefined, decision: Decision | undefined) {
  if (!request || !decision) return { title: 'No request selected', text: 'Select a request of the service. A line shows which statement of the policy decides about it.' };
  const reason = decision.statement === null ? 'No statement fits this request, so it is denied.' : `Statement ${decision.statement + 1} fits this request and ${decision.allowed ? 'allows' : 'denies'} it.`;
  return { title: `${request.action} on ${request.resource}`, text: reason };
}
