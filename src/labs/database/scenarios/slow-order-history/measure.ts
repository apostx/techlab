import type { Database, SqlJsStatic } from 'sql.js';
import { setupScript, type DataSet } from './data';

export interface Measurement {
  /** The lines of EXPLAIN QUERY PLAN. */
  plan: string[];
  /** Rows of the table or of an index that SQLite looked at. */
  rowsRead: number;
  rowsReturned: number;
  /** The answer is the same as without the script of the learner. */
  sameResult: boolean;
}

export interface MeasureJob {
  data: DataSet;
  script: string;
}

export type MeasureOutcome = { ok: true; measurements: Measurement[]; indexes: string[] } | { ok: false; error: string };

/**
 * Runs the queries of the API with the indexes of the learner.
 * To count the rows, each query runs once more with a function in its condition. SQLite calls it for every row
 * that it looks at. The function has no effect on the plan or the result.
 */
export function measure(SQL: SqlJsStatic, { data, script }: MeasureJob): MeasureOutcome {
  const db = new SQL.Database();
  try {
    db.run(setupScript(data));
    const originals = data.requests.map(({ sql }) => read(db, sql));
    db.run(script);

    let seen = 0;
    db.create_function('seen', (_id: number) => {
      seen += 1;
      return 1;
    });
    const measurements = data.requests.map(({ sql }, i) => {
      const plan = read(db, `EXPLAIN QUERY PLAN ${sql}`).map((row) => String(row[3]));
      seen = 0;
      const rows = read(db, counted(sql));
      return { plan, rowsRead: seen, rowsReturned: rows.length, sameResult: JSON.stringify(read(db, sql)) === JSON.stringify(originals[i]) };
    });
    const indexes = read(db, "SELECT name FROM pragma_index_list('orders')").map((row) => String(row[0]));
    return { ok: true, measurements, indexes };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    db.close();
  }
}

export const counted = (sql: string) => sql.replace('WHERE ', 'WHERE seen(id) AND ');

const read = (db: Database, sql: string) => db.exec(sql)[0]?.values ?? [];
