import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import type { MapLayout } from '../../../../platform/components/mapLines';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { sqlite } from '../../../../platform/languages/sqlite';
import { list, plural } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { ResultTable } from '../../components/ResultTable';
import { runSql } from '../../engine/client';
import type { QueryResult } from '../../engine/run';
import { checkSolution, readResult, reconcile, type Customer, type Fate, type Migrated } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { createJob, SCHEMA_SQL, SECOND_DATA, START_SQL, VISIBLE_DATA } from './data';

interface Output extends Migrated {
  /** Result of the last query in the script. */
  result: QueryResult | null;
}

async function evaluate(script: string): Promise<Evaluation<Output>> {
  const [visible, second] = await runSql([createJob(script, VISIBLE_DATA), createJob(script, SECOND_DATA)]);
  const result = readResult(VISIBLE_DATA, visible!);
  if (!result.ok || !visible!.ok) throw new RunError(result.ok ? '' : result.error);
  return { output: { ...result, result: visible!.result }, checks: checkSolution(result, second!) };
}

const LAYOUT: MapLayout = { cards: [38, 33, 17], gap: 6 };
/** Shows spaces at the start and at the end, which nobody can see otherwise. */
const quoteSpaces = (text: string) => (text === text.trim() ? text : `"${text}"`);
const RECORD_ROWS = VISIBLE_DATA.map(({ id, name, email }) => ({ key: id, cells: [id, name, email === null ? null : quoteSpaces(email)] }));

export default function LegacyCustomers() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/legacy-customers', start: START_SQL, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const rows = useMemo(() => (output?.fates ?? []).map((fate) => ({
    key: fate.record.id,
    cells: [describeFate(fate)],
    notice: !hasAllPoints(fate, output!),
  })), [output]);

  const fate = output?.fates.find(({ record }) => record.id === selected);

  return (
    <Workbench
      lab="Database Lab"
      title="Consolidate legacy customer records"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          layout={LAYOUT}
          source={{ title: 'old_customers', instruction: 'Select one to trace it', rowLabel: 'Trace record', columns: ['', 'name', 'email'], tracks: '2ch 11ch minmax(0, 1fr)', rows: RECORD_ROWS }}
          station={{
            title: 'one person',
            note: 'All records with the same address',
            content: fate ? <Person fate={fate} migrated={output!} /> : <p>Select an old record. All records of this person and the new customer appear here.</p>,
          }}
          output={{
            title: 'now',
            columns: ['became'],
            tracks: '1fr',
            summary: '',
            rows,
            message: output ? undefined : error ? 'There is no result yet.' : 'Loading SQLite…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(fate, output)}
        />
      }
      solution={{ name: 'migration.sql', label: 'Migration script', language: sqlite }}
      references={[{ name: 'schema.sql', label: 'Table definitions with the rules', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Run script"
      staleMessage="You changed the script. Run it to update the checks."
      olderResultsMessage="The map and the checks still show your last working script."
      inspector={
        output && (
          <>
            <Inspector title="Reconciliation" open>
              <ResultTable result={toTable(output)} />
            </Inspector>
            {output.result && (
              <Inspector title="Result of your last query" open>
                <ResultTable result={output.result} />
              </Inspector>
            )}
          </>
        )
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Every record and every point has its place. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="Your script runs in SQLite, in this browser tab. Every run starts with the ten old records and empty new tables. The page then reads the new tables and compares them with the old records. A real migration has many more records and rules, and often runs while people still use the old system. Fern & Field and all customers are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

function describeFate({ customerId, rejected }: Fate): string {
  if (customerId !== null) return `customer ${customerId}${rejected === null ? '' : ', rejected'}`;
  return rejected === null ? 'nowhere' : 'rejected';
}

/** The old records of the same person. A record without an address stands alone. */
const findRecords = ({ email, record }: Fate, { fates }: Migrated) => (email === null ? [record] : fates.filter((other) => other.email === email).map((other) => other.record));

/** False if this record did not become a customer, or if the customer has other points than all old records together. Then the line on the map breaks. */
const hasAllPoints = (fate: Fate, migrated: Migrated) =>
  migrated.customers.find(({ id }) => id === fate.customerId)?.points === findRecords(fate, migrated).reduce((sum, { points }) => sum + points, 0);

function Person({ fate, migrated }: { fate: Fate; migrated: Migrated }) {
  const old = findRecords(fate, migrated);
  const ids = new Set(migrated.fates.filter(({ record }) => old.includes(record)).map(({ customerId }) => customerId));
  const customers = migrated.customers.filter(({ id }) => ids.has(id));
  return (
    <>
      <div>
        <h3>{old.length === 1 ? 'Old record' : 'Old records'}</h3>
        <pre>{old.map(print).join('\n')}</pre>
      </div>
      <div>
        <h3>{customers.length > 1 ? 'New customers' : 'New customer'}</h3>
        <pre>{customers.map(print).join('\n') || 'none'}</pre>
      </div>
      {fate.rejected !== null && (
        <div>
          <h3>Rejected</h3>
          <pre>{fate.rejected}</pre>
        </div>
      )}
    </>
  );
}

const print = ({ id, name, email, joined, points }: Omit<Customer, 'email'> & { email: string | null }) =>
  [`${String(id).padEnd(2)} ${name}`, email === null ? 'NULL' : quoteSpaces(email), `${joined ?? 'NULL'}, ${plural(points, 'point')}`].join('\n   ');

function toTable(migrated: Migrated): QueryResult {
  const { records, points } = reconcile(migrated);
  return {
    columns: ['', 'records', 'points'],
    rows: [
      ['old table', records.old, points.old],
      ['moved', records.moved, points.moved],
      ['rejected', records.rejected, points.rejected],
      ['missing', records.missing, points.missing],
    ],
    truncated: false,
  };
}

function describeTrace(fate: Fate | undefined, output: Output | null) {
  if (!fate || !output) return { title: 'No record selected', text: 'Select an old record. The map shows which other records belong to the same person, and what the script made of them.' };
  const { record, email, customerId, rejected } = fate;
  const title = `Record ${record.id}, ${record.name}`;
  if (customerId === null) {
    return { title, text: rejected === null ? `The script did not move this record and did not report it. Its ${plural(record.points, 'point')} are gone.` : 'The script put this record into the table rejected, so that a person can look at it.' };
  }
  const old = findRecords(fate, output);
  const others = old.filter(({ id }) => id !== record.id).map(({ id }) => id);
  const customer = output.customers.find(({ id }) => id === customerId);
  const together = output.fates.filter((other) => other.customerId === customerId && other.record.id !== record.id).map((other) => other.record.id);
  const belongs = `It belongs to customer ${customerId}${together.length > 0 ? `, together with ${together.length === 1 ? 'record' : 'records'} ${list(together.map(String))}` : ''}.`;
  if (email === null) return { title, text: `${belongs} But it has no email address, so nobody knows who this is.` };
  const separated = others.filter((id) => !together.includes(id));
  if (separated.length > 0) return { title, text: `${belongs} Record ${list(separated.map(String))} has the same address, but it became another customer.` };
  const points = old.map((other) => other.points).join(' + ');
  return { title, text: `${belongs} The old ${old.length === 1 ? 'record' : 'records'} had ${points} points, and the customer has ${customer?.points ?? 'none'}.` };
}
