import type { Database, SqlJsStatic } from 'sql.js';
import type { Row } from '../../../../platform/server/run';
import { tryStatement } from '../../../../platform/server/sql';
import { insertRows } from '../../../../platform/sql';
import type { QueryResult } from '../../engine/run';
import { PHASES, SCHEMA_SQL, STATEMENTS, type DataSet, type Order, type Version } from './data';

export interface AppRequest {
  version: Version;
  action: 'save' | 'read';
  error: string | null;
  /** The answer to a request that reads. */
  orders: Row[];
}

export interface PhaseResult {
  /** The step failed. The tool removed its changes, and the release stopped after this phase. */
  stepError: string | null;
  requests: AppRequest[];
  /** Orders that the customers have sent so far. */
  expected: Order[];
  /** The table at the end of the phase. */
  table: QueryResult;
}

export interface MigrationJob {
  script: string;
  data: DataSet;
}

export type MigrationOutcome = { ok: true; phases: PhaseResult[] } | { ok: false; error: string };

const MARKER = /^[ \t]*--[ \t]*step[ \t]*(\d)\b.*$/gim;

/** Splits the script at its lines "-- step 1", "-- step 2" and "-- step 3". */
export function splitSteps(script: string): string[] | null {
  const markers = [...script.matchAll(MARKER)];
  if (markers.map((marker) => marker[1]).join('') !== '123') return null;
  return markers.map((marker, i) => script.slice(i === 0 ? 0 : marker.index, markers[i + 1]?.index));
}

/** Goes through the release plan: runs the steps, and in each phase the statements of the versions that are running. */
export function migrate(SQL: SqlJsStatic, { script, data }: MigrationJob): MigrationOutcome {
  const steps = splitSteps(script);
  if (!steps) return { ok: false, error: 'The script needs three lines that start with “-- step 1”, “-- step 2” and “-- step 3”, in this order.' };

  const db = new SQL.Database();
  try {
    db.run(`${SCHEMA_SQL}\n${insertRows('orders', data.existing.map((order) => ({ ...order })))}`);
    const incoming = [...data.incoming];
    let expected = data.existing;
    const phases: PhaseResult[] = [];
    for (const { step, versions } of PHASES) {
      const stepError = step === null ? null : runStep(db, steps[step - 1]!);
      const orders = versions.map((version) => ({ version, order: incoming.shift()! }));
      expected = [...expected, ...orders.map(({ order }) => order)];
      const requests = [
        ...orders.map(({ version, order }) => send(db, version, 'save', order)),
        ...versions.map((version) => send(db, version, 'read')),
      ];
      const table = db.exec('SELECT * FROM orders ORDER BY 1')[0];
      phases.push({ stepError, requests, expected, table: { columns: table?.columns ?? [], rows: table?.values ?? [], truncated: false } });
      if (stepError) break;
    }
    return { ok: true, phases };
  } catch (error) {
    return { ok: false, error: `The table orders is gone. SQLite: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    db.close();
  }
}

/** Like many migration tools, this one runs each step in a transaction. */
function runStep(db: Database, sql: string): string | null {
  const { error } = tryStatement(db, `BEGIN;\n${sql}\n;COMMIT;`, null);
  // Fails if the step has no open transaction any more.
  if (error) tryStatement(db, 'ROLLBACK', null);
  return error ?? null;
}

function send(db: Database, version: Version, action: 'save' | 'read', order?: Order): AppRequest {
  const { [action]: sql, values } = STATEMENTS[version];
  const { rows = [], error = null } = tryStatement(db, sql, order ? values(order) : []);
  return { version, action, error, orders: action === 'read' ? rows : [] };
}
