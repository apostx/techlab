export type SqlValue = string | number | null;

/** Writes a value as an SQL literal. */
export const literal = (value: SqlValue) => (typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : value === null ? 'NULL' : String(value));

/** Writes INSERT statements. The columns have the names and the order of the object keys. */
export const insertRows = (table: string, rows: Record<string, SqlValue>[]) =>
  rows.map((row) => `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(literal).join(', ')});`).join('\n');

/** Shows a statement with its values in place of the parameters. Only for reading: the database gets both separately. */
export function fillIn(sql: string, values: unknown[] | Record<string, unknown>): string {
  let next = 0;
  // Leaves texts in quotes alone, because they can contain the same characters.
  return sql.replace(/'(?:[^']|'')*'|\?|[:@$]([a-z_]\w*)/gi, (match, name?: string) => {
    if (match.startsWith("'")) return match;
    const value = Array.isArray(values) ? (match === '?' ? values[next++] : undefined) : values[name ?? ''];
    return value === undefined ? match : literal(value as SqlValue);
  });
}

/** Removes the indentation that a statement has in the source code around it. */
export function dedent(sql: string): string {
  const lines = sql.replace(/^\s*\n/, '').trimEnd().split('\n');
  // The first line often starts right after the quote, without indentation.
  const rest = lines.slice(lines[0]!.startsWith(' ') ? 0 : 1).filter((line) => line.trim());
  const indent = Math.min(...rest.map((line) => line.search(/\S/)));
  return lines.map((line) => (/^\s/.test(line) ? line.slice(Math.min(indent, line.search(/\S|$/))) : line)).join('\n');
}
