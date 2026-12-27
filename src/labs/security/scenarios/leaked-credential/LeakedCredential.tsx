import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import { Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { runServers } from '../../../../platform/server/client';
import { list } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { checkSteps, readSteps, type Step } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { CONFIG_JSON, PROVIDER_LOG, START_JS } from './data';
import { serverJob, TOOLS_JS } from './job';

/** A plan with a loop can have many steps. The map shows only the first ones. */
const SHOWN_STEPS = 12;

async function evaluate(plan: string): Promise<Evaluation<Step[]>> {
  const [outcome] = await runServers([serverJob(plan)]);
  if (!outcome!.ok) throw new RunError(outcome!.error);
  const steps = readSteps(outcome!.answers[0]!.body);
  return { output: steps, checks: checkSteps(steps) };
}

export default function LeakedCredential() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/leaked-credential', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const steps = useMemo(() => (output ?? []).slice(0, SHOWN_STEPS), [output]);
  const step = selected === null ? undefined : steps[selected];

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Leaked application credential"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'plan', instruction: 'Select a step', rowLabel: 'Show step', columns: ['step', ''], tracks: '5ch minmax(0, 1fr)', rows: steps.map(({ label }, i) => ({ key: i, cells: [i, label] })) }}
          station={{
            title: 'state',
            note: step ? (selected === 0 ? 'Before the plan' : `After step ${selected}`) : 'After the selected step',
            content: step ? <State step={step} /> : <p>Select a step. The keys and settings after this step appear here.</p>,
          }}
          output={{
            title: 'access',
            columns: ['customers', 'stranger'],
            tracks: '10ch minmax(0, 1fr)',
            summary: '',
            rows: steps.map(({ customersPay, strangerKeys }, i) => ({ key: i, cells: [customersPay ? 'can pay' : 'cannot', strangerKeys.length > 0 ? strangerKeys.join(', ') : 'refused'], notice: !customersPay })),
            message: output ? undefined : error ? 'There are no steps yet.' : 'Starting the plan…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(step, selected)}
        />
      }
      solution={{ name: 'rotate.js', label: 'Plan', language: js }}
      references={[
        { name: 'tools.js', label: 'Functions for the plan', language: js, content: TOOLS_JS },
        { name: 'config.json', label: 'Settings in the repository', language: js, content: CONFIG_JSON },
        { name: 'provider.log', label: 'Log of the payment provider', content: PROVIDER_LOG },
      ]}
      runLabel="Run the plan"
      staleMessage="You changed the plan. Run it to update the checks."
      olderResultsMessage="The map and the checks still show your last working plan."
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'The stranger has lost all access. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The payment provider, the server and the repository are simulated in this browser tab. Your plan really runs, but it changes nothing outside this page. Each run starts from the same state, and the page checks after every step who can use a key. Fennel, its keys and the addresses are invented. The checks help you learn. They are not an exam."
    />
  );
}

function State({ step }: { step: Step }) {
  const width = Math.max(...step.keys.map((key) => key.name.length));
  return (
    <>
      <div>
        <h3>Keys at the provider</h3>
        <pre>{step.keys.map((key) => `${key.id}  ${key.name.padEnd(width)}  ${key.active ? 'active' : 'revoked'}`).join('\n')}</pre>
      </div>
      <div>
        <h3>Key of the running server</h3>
        <pre>{step.serverKey ?? 'none that the provider knows'}</pre>
      </div>
      <div>
        <h3>Latest config.json</h3>
        <pre>{step.config}</pre>
      </div>
    </>
  );
}

function describeTrace(step: Step | undefined, index: number | null) {
  if (!step) return { title: 'No step selected', text: 'Select a step of the plan. The map shows who can use the payment provider after it.' };
  const { customersPay, strangerKeys, serverKey } = step;
  const customers = customersPay ? `Customers can pay, because the server uses ${serverKey}.` : 'Customers cannot pay.';
  const stranger = strangerKeys.length > 0 ? `The stranger knows ${list(strangerKeys)}, and the provider accepts ${strangerKeys.length === 1 ? 'it' : 'them'}.` : 'The provider refuses the stranger.';
  return { title: index === 0 ? 'Before the plan' : `Step ${index}: ${step.label}`, text: `${customers} ${stranger}` };
}
