import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckList, passed } from '../../../../platform/components/CheckList';
import { Hints } from '../../../../platform/components/Hints';
import { ScenarioHeader } from '../../../../platform/components/ScenarioHeader';
import { TermList } from '../../../../platform/components/TermList';
import { useProgress, type ScenarioProgress } from '../../../../platform/progress';
import type { CheckResult } from '../../../../platform/types';
import { ResultTable } from '../../components/ResultTable';
import { SqlEditor } from '../../components/SqlEditor';
import { TraceMap } from '../../components/TraceMap';
import { runSql, SqlRunError } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { checkSolution, euros, readReport, type ReportRow } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { inWeek, SCHEMA_SQL, SECOND_DATA, setupScript, START_SQL, VISIBLE_DATA } from './data';
import styles from './MissingOrders.module.css';

interface Run {
  script: string;
  result: QueryResult | null;
  checks: CheckResult[];
}

const SOURCE_ROWS = VISIBLE_DATA.orders.map((order) => ({
  key: order.id,
  ref: order.customerId,
  cells: [order.id, order.customerId, order.placedOn, order.total.toFixed(2)],
}));
const LOOKUP_ROWS = VISIBLE_DATA.customers.map((customer) => ({ key: customer.id, cells: [customer.id, customer.name] }));

export default function MissingOrders() {
  const [saved, save] = useProgress('database/missing-orders');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [file, setFile] = useState<'query' | 'schema'>('query');
  const [beforeReset, setBeforeReset] = useState<ScenarioProgress | null>(null);
  const latestRun = useRef(0);
  const explanation = useRef<HTMLElement>(null);

  const draft = saved.draft ?? START_SQL;

  const execute = useCallback(async (script: string) => {
    const number = ++latestRun.current;
    setBusy(true);
    setError(null);
    try {
      const [visible, second] = await runSql([VISIBLE_DATA, SECOND_DATA].map((data) => ({ setup: setupScript(data), script })));
      if (number !== latestRun.current) return;
      if (!visible!.ok) return setError(`SQLite: ${visible!.error}`);
      const checks = checkSolution(visible!.result, second!);
      const complete = passed(checks) === checks.length;
      setRun({ script, result: visible!.result, checks });
      save({ lastRun: script, checksPassed: passed(checks), checksTotal: checks.length, ...(complete && { solved: true, explanationOpen: true }) });
    } catch (problem) {
      if (number === latestRun.current) setError(problem instanceof SqlRunError ? problem.message : 'The query could not be run. Reload the page and try again.');
    } finally {
      if (number === latestRun.current) setBusy(false);
    }
  }, [save]);

  // Shows the report as the learner left it, or the original one on the first visit.
  const firstScript = useRef(saved.lastRun ?? START_SQL);
  useEffect(() => {
    void execute(firstScript.current);
  }, [execute]);

  function runDraft() {
    setBeforeReset(null);
    void execute(draft);
  }

  function restart(progress: Partial<ScenarioProgress>) {
    save(progress);
    setSelected(null);
    setFile('query');
    void execute(progress.lastRun ?? START_SQL);
  }

  function reset() {
    setBeforeReset(saved);
    restart({ draft: undefined, lastRun: undefined, hintsShown: 0, explanationOpen: false });
  }

  function undoReset() {
    if (beforeReset) restart(beforeReset);
    setBeforeReset(null);
  }

  const report = useMemo(() => (run ? readReport(run.result) : null), [run]);
  const reportRows = useMemo(() => groupById(report?.ok ? report.rows : []), [report]);
  const complete = run !== null && passed(run.checks) === run.checks.length;

  return (
    <>
      <ScenarioHeader lab="Database Lab" title="Missing orders in a report" situation={situation} onReset={reset} onUndoReset={beforeReset ? undoReset : undefined} />
      <main>
        <div className={`page ${styles.map}`}>
          <TraceMap
            source={{ title: 'orders', instruction: 'Select an order to trace it', rowLabel: 'Trace order', columns: ['id', 'customer_id', 'placed_on', 'total'], tracks: '4fr 11fr 10fr 6fr', rows: SOURCE_ROWS }}
            lookup={{ title: 'customers', columns: ['id', 'name'], tracks: '1fr 4fr', rows: LOOKUP_ROWS }}
            output={{
              title: 'weekly report',
              columns: ['id', 'customer', 'total'],
              tracks: '3fr 7fr 4fr',
              summary: report?.ok ? `${report.rows.length} rows, ${euros(report.rows.reduce((sum, row) => sum + (row.total ?? 0), 0))}` : '',
              rows: reportRows,
              message: !report ? (error ? 'There is no report yet.' : 'Loading SQLite…') : !report.ok ? <NotAReport problem={report.problem} /> : report.rows.length === 0 ? 'The report is empty.' : undefined,
            }}
            selected={selected}
            onSelect={setSelected}
            trace={describeTrace(selected, report?.ok ? report.rows : null)}
          />
        </div>

        <div className={styles.sheet}>
          <div className={`page ${styles.work}`}>
            <section className={styles.query} aria-label="Report query">
              <div className={styles.toolbar}>
                <div className={styles.files}>
                  <button type="button" aria-pressed={file === 'query'} onClick={() => setFile('query')}>weekly_report.sql</button>
                  <button type="button" aria-pressed={file === 'schema'} onClick={() => setFile('schema')}>schema.sql</button>
                </div>
                <button type="button" className="button primary" disabled={busy} onClick={runDraft} title="Ctrl + Enter or ⌘ + Enter in the editor">Run query</button>
              </div>
              <div>
                {file === 'query' ? (
                  <SqlEditor key="query" label="Report query" value={draft} onChange={(value) => save({ draft: value })} onRun={runDraft} />
                ) : (
                  <SqlEditor key="schema" label="Table definitions, read only" value={SCHEMA_SQL} readOnly />
                )}
                <div role="alert">
                  {error && (
                    <p className={styles.error}>
                      {error}
                      {run && <span>The report and the checks still show your last working query.</span>}
                    </p>
                  )}
                </div>
              </div>
              {run?.result && (
                // A result that does not fit the map opens by itself.
                <details key={String(report?.ok)} className={styles.result} open={!report?.ok}>
                  <summary>Query result as a table</summary>
                  <ResultTable result={run.result} />
                </details>
              )}
              <TermList ids={TERMS} />
            </section>

            <div className={styles.side}>
              <CheckList checks={run?.checks ?? []} stale={run !== null && !busy && run.script !== draft} />
              {complete && saved.explanationOpen && (
                <button type="button" className="button primary" onClick={() => explanation.current?.focus()}>Read the explanation</button>
              )}
            </div>
            <Hints hints={HINTS} shown={saved.hintsShown} onShowNext={() => save({ hintsShown: saved.hintsShown + 1 })} />
          </div>
        </div>

        {saved.explanationOpen && (
          <section ref={explanation} tabIndex={-1} className={styles.explanation} aria-labelledby="explanation-title">
            <div className="page">
              <h2 id="explanation-title">The report is complete. Here is why.</h2>
              <div className={styles.causes}><Explanation /></div>
              <div className={styles.recap}><InterviewRecap /></div>
            </div>
          </section>
        )}
      </main>
      <footer className={styles.footer}>
        <p className="page">Your queries run in SQLite, in this browser tab. Every run starts with new tables, so nothing you write can break the data. Kestrel Outdoor, its customers and the payment provider are invented. All test data is part of this page, so the checks help you learn. They are not an exam.</p>
      </footer>
    </>
  );
}

function NotAReport({ problem }: { problem: string }) {
  return (
    <>
      <p>{problem}</p>
      <p>You find the full result under the query.</p>
    </>
  );
}

/** One map row for each order id. A repeated id shows how often it occurs. */
function groupById(rows: ReportRow[]) {
  const groups = new Map<number, ReportRow[]>();
  for (const row of rows) groups.set(row.id, [...(groups.get(row.id) ?? []), row]);
  return [...groups].map(([id, group]) => {
    const { customer, total } = group[0]!;
    return { key: id, cells: [group.length > 1 ? `${id} ×${group.length}` : id, customer, total?.toFixed(2) ?? null] };
  });
}

function describeTrace(id: number | null, rows: ReportRow[] | null) {
  const order = VISIBLE_DATA.orders.find((candidate) => candidate.id === id);
  if (!order) return { title: 'No order selected', text: 'Select an order in the orders table to follow it into the report.' };
  const customer = VISIBLE_DATA.customers.find((candidate) => candidate.id === order.customerId);
  const link = customer ? `customer_id ${customer.id} points to ${customer.name}.` : 'customer_id is NULL, so the order points to no customer.';
  const matches = rows?.filter((row) => row.id === id) ?? [];
  const outcome =
    rows === null ? '' // The last query returned something else than a report.
    : matches.length > 1 ? `The order is in the report ${matches.length} times.`
    : matches.length === 1 ? (matches[0]!.customer?.trim() ? `The report shows “${matches[0]!.customer}”.` : 'The order is in the report, but without a customer name.')
    : inWeek(order) ? 'The order is not in the report.'
    : 'The order was placed in another week, so it does not belong in the report.';
  return { title: `Order ${order.id}`, text: `${link} ${outcome}`.trim() };
}
