import type { Database, SqlJsStatic } from 'sql.js';

export type SqlValue = string | number | null | Uint8Array;

export interface QueryResult {
  columns: string[];
  rows: SqlValue[][];
  /** True when the query returned more than MAX_ROWS rows. The rest is not read. */
  truncated: boolean;
}

/** One script, run against its own new database. */
export interface SqlJob {
  setup: string;
  script: string;
  /** Statements of the application, which run after the script. An error in one does not stop the next. */
  after?: string[];
}

type StatementOutcome = { ok: true; result: QueryResult | null } | { ok: false; error: string };

export type SqlOutcome = { ok: true; result: QueryResult | null; after: StatementOutcome[] } | { ok: false; error: string };

export const MAX_ROWS = 1000;

/**
 * Creates an empty database, runs the setup and then the learner's script.
 * Every call starts from the same data, so a script cannot damage a later run.
 * The result is that of the last statement that returns columns.
 */
export function runJob(SQL: SqlJsStatic, { setup, script, after = [] }: SqlJob): SqlOutcome {
  const db = new SQL.Database();
  try {
    db.run(setup);
    const outcome = runScript(db, script);
    return outcome.ok ? { ...outcome, after: after.map((statement) => runScript(db, statement)) } : outcome;
  } finally {
    db.close();
  }
}

function runScript(db: Database, script: string): StatementOutcome {
  try {
    let result: QueryResult | null = null;
    for (const statement of db.iterateStatements(script)) {
      const columns = statement.getColumnNames();
      const rows: SqlValue[][] = [];
      let truncated = false;
      while (statement.step()) {
        if (rows.length === MAX_ROWS) {
          truncated = true;
          break;
        }
        rows.push(statement.get() as SqlValue[]);
      }
      if (columns.length > 0) result = { columns, rows, truncated };
    }
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
