import { useState, type ReactNode } from 'react';
import { LABS } from '../catalogue';
import type { TermId } from '../glossary';
import type { Hint } from '../types';
import { useScenario, type Evaluation } from '../useScenario';
import type { MapTable, TraceText } from './MapFrame';
import type { MapLayout } from './mapLines';
import { StationMap } from './StationMap';
import { Inspector, Workbench, type SourceFile } from './Workbench';

/** Texts and code that every scenario exports from its content file. */
export interface ScenarioContent {
  TERMS: TermId[];
  situation: ReactNode;
  HINTS: Hint[];
  Explanation: () => ReactNode;
  InterviewRecap: () => ReactNode;
}

/** A view of the step that the learner selected. */
interface StepView<Output> {
  title: string;
  /** Shown until the learner selects a step. */
  empty: string;
  show: (output: Output, index: number) => ReactNode;
}

interface Props<Output> {
  /** Key of the scenario, such as "database/stale-cache". */
  id: string;
  start: string;
  evaluate: (solution: string) => Promise<Evaluation<Output>>;
  content: ScenarioContent;
  explanationTitle: string;
  /** What is real and what is simulated. */
  note: string;
  solution: SourceFile;
  references: (SourceFile & { content: string })[];
  runLabel: string;
  layout?: MapLayout;
  /** The steps of the scenario, such as requests. The row with the key 1 has the index 0. */
  steps: MapTable & { instruction: string; rowLabel: string };
  station: StepView<Output> & { note: string };
  results: { title: string; columns: string[]; tracks: string; row: (output: Output, index: number) => { cells: ReactNode[]; notice?: boolean } | null };
  trace: { empty: TraceText; describe: (output: Output, index: number) => TraceText };
  /** Raw data of the selected step, below the checks. */
  inspectors?: StepView<Output>[];
  /** Raw data of the whole run. */
  overview?: { title: string; show: (output: Output) => ReactNode };
}

/** A scenario in which the learner follows single steps from the request to its result. */
export function TraceScenario<Output>({ id, start, evaluate, content, steps, station, results, trace, inspectors = [], overview, ...props }: Props<Output>) {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id, start, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const lab = LABS.find((candidate) => id.startsWith(`${candidate.id}/`))!;
  const { title } = lab.scenarios.find((candidate) => id === `${lab.id}/${candidate.id}`)!;
  const index = selected === null ? null : selected - 1;
  const show = (view: StepView<Output>) => (output && index !== null ? view.show(output, index) : <p>{view.empty}</p>);

  const rows = output === null ? [] : steps.rows.flatMap(({ key }) => {
    const row = results.row(output, key - 1);
    return row ? [{ key, ...row }] : [];
  });

  return (
    <Workbench
      lab={lab.title}
      title={title}
      situation={content.situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          layout={props.layout}
          source={steps}
          station={{ title: station.title, note: station.note, content: show(station) }}
          output={{ title: results.title, columns: results.columns, tracks: results.tracks, summary: '', rows, message: output ? undefined : error ? 'There is no result yet.' : 'Loading…' }}
          selected={selected}
          onSelect={setSelected}
          trace={output && index !== null ? trace.describe(output, index) : trace.empty}
        />
      }
      solution={props.solution}
      references={props.references}
      runLabel={props.runLabel}
      staleMessage="You changed the code. Run it again to update the checks."
      olderResultsMessage="The map and the checks still show your last working version."
      inspector={
        <>
          {inspectors.map((view, i) => <Inspector key={view.title} title={view.title} open={i === 0}>{show(view)}</Inspector>)}
          {overview && output && <Inspector title={overview.title} open>{overview.show(output)}</Inspector>}
        </>
      }
      terms={content.TERMS}
      hints={content.HINTS}
      explanation={{ title: props.explanationTitle, body: <content.Explanation />, recap: <content.InterviewRecap /> }}
      note={props.note}
    />
  );
}
