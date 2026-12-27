import type { Database } from 'sql.js';
import type { Row } from './run';

export type SqlValues = (string | number | null)[] | Row;

const MAX_ROWS = 1000;

export const readNumber = (db: Database, sql: string) => db.exec(sql)[0]!.values[0]![0] as number;

export interface SqlReply {
  rows?: Row[];
  changes?: number;
  lastInsertRowid?: number;
  error?: string;
}

/** Runs a statement and returns its error as a value. */
export function tryStatement(db: Database, sql: string, values: SqlValues | null): SqlReply {
  try {
    // db.exec() has no values and can contain several statements.
    if (values === null) {
      db.run(sql);
      return {};
    }
    const statement = db.prepare(sql);
    try {
      // Named values work with each prefix that SQLite knows.
      statement.bind(Array.isArray(values) ? values : Object.fromEntries(Object.entries(values).flatMap(([name, value]) => [':', '@', '$'].map((prefix) => [prefix + name, value]))));
      const rows: Row[] = [];
      while (rows.length < MAX_ROWS && statement.step()) rows.push(statement.getAsObject() as Row);
      return { rows, changes: db.getRowsModified(), lastInsertRowid: readNumber(db, 'SELECT last_insert_rowid()') };
    } finally {
      statement.free();
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
