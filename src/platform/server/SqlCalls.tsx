import { fillIn } from '../sql';
import { plural } from '../text';
import type { SqlCall } from './run';

const CHANGES_ROWS = /^(insert|update|delete|replace)\b/i;
const READS_ROWS = /^(select|with)\b/i;

/** A statement in one line, with its values and its result. */
export function describeCall({ sql, values, rows, changes, error }: SqlCall): string {
  const text = fillIn(sql, values).replace(/\s+/g, ' ').trim();
  if (error) return `${text}\n  → ${error}`;
  if (CHANGES_ROWS.test(text)) return `${text}\n  → ${plural(changes, 'row')} changed`;
  return READS_ROWS.test(text) ? `${text}\n  → ${plural(rows, 'row')}` : text;
}

/** What a server sent to its database during one request. */
export function SqlCalls({ calls, max = 6 }: { calls: SqlCall[]; max?: number }) {
  if (calls.length === 0) return <p>The server sent nothing to the database.</p>;
  const more = calls.length - max;
  return (
    <>
      <pre>{calls.slice(0, max).map(describeCall).join('\n')}</pre>
      {more > 0 && <p>… and {plural(more, 'more statement')}.</p>}
    </>
  );
}
