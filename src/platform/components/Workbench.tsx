import type { Extension } from '@codemirror/state';
import { useRef, useState, type ReactNode } from 'react';
import type { TermId } from '../glossary';
import type { Hint } from '../types';
import type { ScenarioState } from '../useScenario';
import { CheckList } from './CheckList';
import { CodeEditor } from './CodeEditor';
import { Hints } from './Hints';
import { ScenarioHeader } from './ScenarioHeader';
import { TermList } from './TermList';
import styles from './Workbench.module.css';

export interface SourceFile {
  name: string;
  /** Says what the file is, for screen readers. */
  label: string;
  language?: Extension;
}

interface Props {
  lab: string;
  title: string;
  situation: ReactNode;
  scenario: ScenarioState;
  /** The view in which the learner investigates the evidence. */
  map: ReactNode;
  /** The file that the learner changes. */
  solution: SourceFile;
  /** Other files that help to understand it. Read only. */
  references: (SourceFile & { content: string })[];
  runLabel: string;
  staleMessage: string;
  /** Follows an error message when older results are still visible. */
  olderResultsMessage: string;
  /** The raw output, next to the editor or below it. */
  inspector?: ReactNode;
  terms: TermId[];
  hints: Hint[];
  explanation: { title: string; body: ReactNode; recap: ReactNode };
  /** What is real and what is simulated. */
  note: string;
}

/** The page of a scenario. All labs use it, each with its own map, files and texts. */
export function Workbench(props: Props) {
  const { scenario, solution, references } = props;
  const [openFile, setOpenFile] = useState(solution.name);
  const explanation = useRef<HTMLElement>(null);
  const reference = references.find((file) => file.name === openFile);

  function reset() {
    setOpenFile(solution.name);
    scenario.reset();
  }

  return (
    <>
      <ScenarioHeader lab={props.lab} title={props.title} situation={props.situation} onReset={reset} onUndoReset={scenario.undoReset} />
      <main>
        <div className={`page ${styles.map}`}>{props.map}</div>

        <div className={styles.sheet}>
          <div className={`page ${styles.work}`}>
            <section className={styles.solution} aria-label="Solution">
              <div className={styles.toolbar}>
                <div className={styles.files}>
                  {[solution, ...references].map((file) => (
                    <button key={file.name} type="button" aria-pressed={file.name === openFile} onClick={() => setOpenFile(file.name)}>{file.name}</button>
                  ))}
                </div>
                <button type="button" className="button primary" disabled={scenario.busy} onClick={scenario.run} title="Ctrl + Enter or ⌘ + Enter in the editor">{props.runLabel}</button>
              </div>
              <div>
                {reference ? (
                  <CodeEditor key={reference.name} label={`${reference.label}, read only`} language={reference.language} value={reference.content} readOnly />
                ) : (
                  <CodeEditor key={solution.name} label={solution.label} language={solution.language} value={scenario.solution} onChange={scenario.setSolution} onRun={scenario.run} />
                )}
                <div role="alert">
                  {scenario.error && (
                    <p className={styles.error}>
                      {scenario.error}
                      {scenario.checks.length > 0 && <span>{props.olderResultsMessage}</span>}
                    </p>
                  )}
                </div>
              </div>
              <TermList ids={props.terms} />
            </section>
            {props.inspector && <div className={styles.inspection}>{props.inspector}</div>}

            <div className={styles.side}>
              <CheckList checks={scenario.checks} staleMessage={scenario.stale ? props.staleMessage : undefined} />
              {scenario.complete && scenario.explanationOpen && (
                <button type="button" className="button primary" onClick={() => explanation.current?.focus()}>Read the explanation</button>
              )}
            </div>
            <Hints hints={props.hints} shown={scenario.hintsShown} onShowNext={scenario.showNextHint} />
          </div>
        </div>

        {scenario.explanationOpen && (
          <section ref={explanation} tabIndex={-1} className={styles.explanation} aria-labelledby="explanation-title">
            <div className="page">
              <h2 id="explanation-title">{props.explanation.title}</h2>
              <div className={styles.causes}>{props.explanation.body}</div>
              <div className={styles.recap}>
                <h3>In an interview</h3>
                <div>{props.explanation.recap}</div>
              </div>
            </div>
          </section>
        )}
      </main>
      <footer className={styles.footer}>
        <p className="page">{props.note}</p>
      </footer>
    </>
  );
}

/** A part of the raw output that opens on request. */
export function Inspector({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className={styles.inspector} open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
