import type { QueryResult, SqlValue } from './engine/run';

export type TableResult<Column extends string> = { ok: true; rows: Record<Column, SqlValue>[] } | { ok: false; problem: string };

/** Reads the named columns of a query result, in any order, or says why it is not the expected report. */
export function readColumns<Column extends string>(result: QueryResult | null, columns: readonly Column[]): TableResult<Column> {
  if (!result) return { ok: false, problem: 'The query returned no result table.' };
  const position = (name: string) => result.columns.findIndex((column) => column.toLowerCase() === name);
  const missing = columns.filter((name) => position(name) < 0);
  if (missing.length > 0) {
    return { ok: false, problem: `The report needs the columns ${columns.slice(0, -1).join(', ')} and ${columns.at(-1)}. Not in your result: ${missing.join(', ')}.` };
  }
  if (result.truncated) return { ok: false, problem: `The query returned more than ${result.rows.length} rows, so the checks did not run.` };
  const positions = columns.map((name) => [name, position(name)] as const);
  return { ok: true, rows: result.rows.map((row) => Object.fromEntries(positions.map(([name, i]) => [name, row[i] ?? null])) as Record<Column, SqlValue>) };
}

export const asNumber = (value: SqlValue) => (value === null || value === '' ? null : Number(value));
export const asText = (value: SqlValue) => (value === null ? null : String(value));

/** Amounts are compared in cents, because sums of decimal numbers are not exact. */
export const cents = (amount: number) => Math.round(amount * 100);
export const euros = (amount: number) => `€${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Writes a value as SQL text. */
export const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
