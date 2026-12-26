import type { QueryResult, SqlValue } from '../engine/run';
import styles from './ResultTable.module.css';

const SHOWN_ROWS = 50;

function Cell({ value }: { value: SqlValue }) {
  if (value === null) return <i>NULL</i>;
  return <>{value instanceof Uint8Array ? `${value.length} bytes` : value}</>;
}

/** The unchanged result of a query, whatever its columns are. */
export function ResultTable({ result }: { result: QueryResult }) {
  const hidden = result.rows.length - SHOWN_ROWS;
  return (
    <div className={styles.scroll} tabIndex={0} role="region" aria-label="Query result">
      <table>
        <thead>
          <tr>{result.columns.map((column, i) => <th key={i} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody>
          {result.rows.slice(0, SHOWN_ROWS).map((row, r) => (
            <tr key={r}>
              {row.map((value, c) => (
                <td key={c}><Cell value={value} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {result.rows.length === 0 && <p>The query returned no rows.</p>}
      {hidden > 0 && <p>{result.truncated ? 'Only the first 50 rows are shown.' : `${hidden} more rows are not shown.`}</p>}
    </div>
  );
}
