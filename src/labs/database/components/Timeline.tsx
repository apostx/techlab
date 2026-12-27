import { fillIn } from '../../../platform/sql';
import { plural } from '../../../platform/text';
import type { TimelineEvent } from '../engine/concurrent';
import styles from './Timeline.module.css';

/** What two servers did, from the first statement to the last answer. */
export function Timeline({ events, names }: { events: TimelineEvent[]; names: [string, string] }) {
  return (
    <ol className={styles.timeline}>
      {events.map((event, i) => (
        <li key={i} data-server={event.server}>
          <span className={styles.who}>{names[event.server]}</span>
          <pre>{describeEvent(event, names)}</pre>
        </li>
      ))}
    </ol>
  );
}

const CHANGES_ROWS = /^(insert|update|delete|replace)\b/i;

function describeEvent(event: TimelineEvent, names: [string, string]): string {
  if (event.type === 'answer') return event.status === null ? 'no answer' : `answer with status ${event.status}`;
  const text = fillIn(event.sql, event.values).replace(/\s+/g, ' ').trim();
  if (event.type === 'wait') return `${text}\n→ waits for the transaction of ${names[1 - event.server]}`;
  if (event.error) return `${text}\n→ ${event.error}`;
  if (event.rows.length > 0) return `${text}\n→ ${event.rows.length > 1 ? plural(event.rows.length, 'row') : Object.entries(event.rows[0]!).map(([column, value]) => `${column} ${value ?? 'NULL'}`).join(', ')}`;
  if (/^select\b/i.test(text)) return `${text}\n→ no row`;
  return CHANGES_ROWS.test(text) && event.changes !== 1 ? `${text}\n→ ${plural(event.changes, 'row')} changed` : text;
}
