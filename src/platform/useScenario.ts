import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress, type ScenarioProgress } from './progress';
import type { CheckResult } from './types';
import { RunError } from './worker/client';

export interface Evaluation<Output> {
  /** What the solution produced. The scenario shows it on its map. */
  output: Output;
  checks: CheckResult[];
}

interface Options<Output> {
  /** Key of the saved progress, such as "database/missing-orders". */
  id: string;
  /** The solution as the learner first finds it. */
  start: string;
  /**
   * Runs a solution and checks the outcome. Throws a RunError when it cannot run.
   * Define it outside the component, so that it stays the same between renders.
   */
  evaluate: (solution: string) => Promise<Evaluation<Output>>;
  /** Called after a reset and its undo. Clears what the scenario shows on its own. */
  onRestart?: () => void;
}

export const passed = (checks: CheckResult[]) => checks.filter((check) => check.status === 'pass').length;

/** The course of every scenario: edit, run, check, get hints, reset, and continue later. */
export function useScenario<Output>({ id, start, evaluate, onRestart }: Options<Output>) {
  const [saved, save] = useProgress(id);
  const [run, setRun] = useState<(Evaluation<Output> & { solution: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [beforeReset, setBeforeReset] = useState<ScenarioProgress | null>(null);
  const [restarts, setRestarts] = useState(0);
  const latestRun = useRef(0);

  const solution = saved.draft ?? start;

  const execute = useCallback(async (script: string) => {
    const number = ++latestRun.current;
    setBusy(true);
    setError(null);
    try {
      const evaluation = await evaluate(script);
      if (number !== latestRun.current) return;
      const { checks } = evaluation;
      const complete = passed(checks) === checks.length;
      setRun({ ...evaluation, solution: script });
      save({ lastRun: script, checksPassed: passed(checks), checksTotal: checks.length, ...(complete && { solved: true, explanationOpen: true }) });
    } catch (problem) {
      if (number === latestRun.current) setError(problem instanceof RunError ? problem.message : 'The solution could not be run. Reload the page and try again.');
    } finally {
      if (number === latestRun.current) setBusy(false);
    }
  }, [evaluate, save]);

  // Shows the last run of the learner, or the original solution on the first visit.
  const first = useRef(saved.lastRun ?? start);
  useEffect(() => {
    void execute(first.current);
  }, [execute]);

  function restart(progress: Partial<ScenarioProgress>) {
    save(progress);
    setRestarts((count) => count + 1);
    onRestart?.();
    void execute(progress.lastRun ?? start);
  }

  return {
    solution,
    setSolution: (draft: string) => save({ draft }),
    run: () => {
      setBeforeReset(null);
      void execute(solution);
    },
    output: run?.output ?? null,
    checks: run?.checks ?? [],
    error,
    busy,
    /** The solution was edited after its last run. */
    stale: run !== null && !busy && run.solution !== solution,
    complete: run !== null && passed(run.checks) === run.checks.length,
    hintsShown: saved.hintsShown,
    showNextHint: () => save({ hintsShown: saved.hintsShown + 1 }),
    explanationOpen: saved.explanationOpen,
    /** Changes with every reset. Use it as a key to give a view a new start. */
    restarts,
    reset: () => {
      setBeforeReset(saved);
      restart({ draft: undefined, lastRun: undefined, hintsShown: 0, explanationOpen: false });
    },
    /** Present after a reset, until the learner runs a solution. */
    undoReset: beforeReset
      ? () => {
          setBeforeReset(null);
          restart(beforeReset);
        }
      : undefined,
  };
}

export type ScenarioState = Omit<ReturnType<typeof useScenario>, 'output'>;
