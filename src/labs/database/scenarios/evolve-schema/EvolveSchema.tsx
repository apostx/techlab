import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import type { MapLayout } from '../../../../platform/components/mapLines';
import { Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { list } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import type { QueryResult } from '../../engine/run';
import { checkSolution, findWrongOrders } from './checks';
import { runMigration } from './client';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { PHASES, SCHEMA_SQL, SECOND_DATA, START_SQL, versionFile, VISIBLE_DATA, type Version } from './data';
import type { AppRequest, PhaseResult } from './migrate';

async function evaluate(script: string): Promise<Evaluation<PhaseResult[]>> {
  const [visible, second] = await runMigration([{ script, data: VISIBLE_DATA }, { script, data: SECOND_DATA }]);
  if (!visible!.ok) throw new RunError(visible!.error);
  return { output: visible!.phases, checks: checkSolution(visible!.phases, second!) };
}

const LAYOUT: MapLayout = { cards: [31, 37, 20], gap: 6 };
const PHASE_ROWS = PHASES.map(({ step, versions }, i) => ({ key: i + 1, cells: [i + 1, step ? `step ${step}` : 'no change', versions.join(' and ')] }));

export default function EvolveSchema() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/evolve-schema', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const rows = useMemo(() => (output ? PHASES : []).map((_, i) => {
    const phase = output![i];
    if (!phase) return { key: i + 1, cells: ['–', 'not reached'], notice: true };
    const works = phase.requests.filter((request) => !request.error).length;
    const [missing, wrong] = [countMissing(phase), countWrong(phase)];
    const totals = missing > 0 ? `${missing} missing` : wrong > 0 ? `${wrong} wrong` : canRead(phase) ? 'right' : 'unknown';
    return { key: i + 1, cells: [`${works} of ${phase.requests.length}`, totals], notice: works < phase.requests.length || totals !== 'right' };
  }), [output]);

  const phase = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Database Lab"
      title="Evolve a database schema used by a running application"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          layout={LAYOUT}
          source={{ title: 'release', instruction: 'Select a phase to trace it', rowLabel: 'Trace phase', columns: ['', 'database', 'running app'], tracks: '1ch 1fr 1fr', rows: PHASE_ROWS }}
          station={{
            title: 'orders',
            note: 'The table at the end of the phase',
            content: phase ? <Phase phase={phase} /> : selected && output ? <p>The release stopped before this phase.</p> : <p>Select a phase. The table and the requests of the app appear here.</p>,
          }}
          output={{
            title: 'app',
            columns: ['requests', 'totals'],
            tracks: '8ch minmax(0, 1fr)',
            summary: '',
            rows,
            message: output ? undefined : error ? 'There is no result yet.' : 'Loading SQLite…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(selected, phase, output !== null)}
        />
      }
      solution={{ name: 'steps.sql', label: 'Script with the three steps', language: sqlite }}
      references={[
        { name: 'schema.sql', label: 'Table definition before the release', language: sqlite, content: SCHEMA_SQL },
        ...(['v1', 'v2', 'v3'] as Version[]).map((version) => ({ name: `${version}.js`, label: `Server code of ${version}`, language: js, content: versionFile(version) })),
      ]}
      runLabel="Run release"
      staleMessage="You changed the script. Run the release again to update the checks."
      olderResultsMessage="The map and the checks still show your last working script."
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'The app never stopped, and no total is lost. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your steps run in SQLite, in this browser tab, with a new table each time. The servers are not simulated. In each phase, the page runs the statements from the files of the versions that are active: each version saves one order and then reads all orders. In a real release, a phase takes minutes, and many requests arrive at the same time. Rind & Rye and its orders are invented. The checks help you learn. They are not an exam."
    />
  );
}

const canRead = (phase: PhaseResult) => phase.requests.some(({ action, error }) => action === 'read' && !error);
/** Orders that customers sent, but that are not in the table. */
const countMissing = ({ expected, table }: PhaseResult) => expected.length - table.rows.length;
/** Orders that at least one version shows wrongly. */
const countWrong = (phase: PhaseResult) => new Set(findWrongOrders(phase).map(({ order }) => order.customer)).size;

function Phase({ phase: { stepError, requests, table } }: { phase: PhaseResult }) {
  return (
    <>
      {stepError && (
        <div>
          <h3>The step failed</h3>
          <pre>{stepError}</pre>
        </div>
      )}
      <pre>{printTable(table)}</pre>
      <div>
        <h3>Requests of the app</h3>
        <pre>{requests.map(describeRequest).join('\n')}</pre>
      </div>
    </>
  );
}

const describeRequest = ({ version, action, error }: AppRequest) => `${version} ${action === 'save' ? 'saves an order' : 'reads all orders'}: ${error ?? 'works'}`;

function printTable({ columns, rows }: QueryResult): string {
  const lines = [columns, ...rows.map((row) => row.map((value) => (value === null ? 'NULL' : String(value))))];
  const widths = columns.map((_, i) => Math.max(...lines.map((line) => line[i]!.length)));
  return lines.map((line) => line.map((text, i) => text.padEnd(widths[i]!)).join('  ').trimEnd()).join('\n');
}

function describeTrace(selected: number | null, phase: PhaseResult | undefined, loaded: boolean) {
  if (selected === null || !loaded) return { title: 'No phase selected', text: 'Select a phase. The map shows the table, and whether the running versions of the app can work with it.' };
  if (!phase) return { title: `Phase ${selected}`, text: 'The release stopped because a step before this phase failed.' };
  const { step, versions } = PHASES[selected - 1]!;
  const failed = [...new Set(phase.requests.filter((request) => request.error).map((request) => request.version))];
  const missing = countMissing(phase);
  const wrong = countWrong(phase);
  const text = [
    phase.stepError && `Step ${step} failed, and the tool removed its changes.`,
    failed.length > 0 ? `Requests of ${list(failed)} fail.` : `All requests of ${list(versions)} work.`,
    missing > 0 ? `${missing} of ${phase.expected.length} orders could not be saved.` : wrong > 0 ? `${wrong} of ${phase.expected.length} orders have a wrong total.` : `All ${phase.expected.length} orders have the right total.`,
  ].filter(Boolean).join(' ');
  return { title: `Phase ${selected}: ${step ? `step ${step}, then ` : ''}${versions.join(' and ')}`, text };
}
