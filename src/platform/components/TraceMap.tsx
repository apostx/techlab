import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { HEAD, ROW, traceLines } from './traceLines';
import styles from './TraceMap.module.css';

export interface MapRow {
  key: number;
  cells: ReactNode[];
}

export interface SourceRow extends MapRow {
  /** Key of the lookup row that this row points to. */
  ref: number | null;
}

export interface OutputRow extends MapRow {
  /** The row is an answer without the data, such as a refusal. */
  notice?: boolean;
}

interface MapTable<Row> {
  title: string;
  columns: string[];
  /** CSS grid tracks, one for each column. */
  tracks: string;
  rows: Row[];
}

interface Props {
  source: MapTable<SourceRow> & { instruction: string; rowLabel: string };
  lookup: MapTable<MapRow>;
  output: MapTable<OutputRow> & {
    summary: string;
    /** Shown in place of the rows, for example while loading. */
    message?: ReactNode;
  };
  selected: number | null;
  onSelect: (key: number) => void;
  /** Says in words what the lines show for the selected row. */
  trace: { title: string; text: string };
}

/** Below this width the lines have no space. The trace then opens under the selected row. */
const WIDE = 1080;
const TRAIL_LENGTH = 3;

/**
 * Follows one row from a source table, through the table it points to, into the output.
 * Lines appear only for rows that the learner selects, so the map never points at the problem by itself.
 */
export function TraceMap({ source, lookup, output, selected, onSelect, trace }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [trail, setTrail] = useState<number[]>([]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);

  function select(key: number) {
    if (selected !== null && selected !== key) {
      setTrail([...trail.filter((old) => old !== selected && old !== key), selected].slice(-TRAIL_LENGTH));
    }
    onSelect(key);
  }

  const wide = width >= WIDE;
  const outputRows = new Map(output.rows.map((row) => [row.key, row]));
  const sourceKeys = new Set(source.rows.map((row) => row.key));
  const extraRows = output.rows.filter((row) => !sourceKeys.has(row.key));
  const selectedRow = source.rows.find((row) => row.key === selected);
  const visibleTrail = selected === null ? [] : trail.filter((key) => key !== selected);

  const lines = !wide ? [] : [...visibleTrail, ...(selected === null ? [] : [selected])].flatMap((key) => {
    const row = source.rows.findIndex((candidate) => candidate.key === key);
    if (row < 0) return [];
    const target = lookup.rows.findIndex((candidate) => candidate.key === source.rows[row]!.ref);
    const result = outputRows.get(key);
    const arrival = !result ? 'nothing' : result.notice ? 'notice' : 'data';
    return [{ key, current: key === selected, ...traceLines({ width, row, target: target < 0 ? null : target, arrival }) }];
  });

  const size = { '--head': `${HEAD}px`, '--row': `${ROW}px` } as CSSProperties;

  return (
    <div ref={host} className={styles.map} data-wide={wide} style={size}>
      {wide && (
        <svg className={styles.lines} aria-hidden="true" width={width} height={HEAD + ROW * source.rows.length}>
          {lines.map((line) => (
            <g key={`${line.key}-${line.current}-${line.paths.map((path) => path.dotted)}`} data-current={line.current}>
              {line.paths.map((path) => <path key={path.d} d={path.d} data-dotted={path.dotted} pathLength={path.dotted ? undefined : 1} />)}
              {line.end && <circle cx={line.end.x} cy={line.end.y} r="7" />}
            </g>
          ))}
        </svg>
      )}

      <section className={styles.card} aria-label={source.title}>
        <Head title={source.title} note={source.instruction} table={source} />
        <ul>
          {source.rows.map((row) => (
            <li key={row.key}>
              <button type="button" className={styles.row} style={{ gridTemplateColumns: source.tracks }} aria-pressed={row.key === selected} onClick={() => select(row.key)}>
                <span className="hidden">{source.rowLabel}</span>
                <Cells row={row} />
              </button>
              {!wide && row.key === selected && <p className={styles.inlineTrace} aria-live="polite">{trace.text}</p>}
            </li>
          ))}
        </ul>
      </section>

      <div className={styles.middle}>
        <section className={styles.card} aria-label={lookup.title}>
          <Head title={lookup.title} table={lookup} />
          <ul>
            {lookup.rows.map((row) => (
              <li key={row.key} className={styles.row} style={{ gridTemplateColumns: lookup.tracks }} data-on={selectedRow?.ref === row.key}>
                <Cells row={row} />
              </li>
            ))}
          </ul>
        </section>
        {wide && (
          <p className={styles.trace} aria-live="polite">
            <strong>{trace.title}</strong>
            {trace.text}
          </p>
        )}
      </div>

      <section className={styles.card} aria-label={output.title}>
        <Head title={output.title} note={output.summary} table={output} />
        {output.message ? (
          <div className={styles.message}>{output.message}</div>
        ) : (
          <ul>
            {/* Each output row stands next to its source row. A gap means that the source row did not arrive. */}
            {source.rows.map(({ key }) => {
              const row = outputRows.get(key);
              if (!row) return wide && <li key={key} className={styles.gap} aria-hidden="true" />;
              return (
                <li key={key} className={styles.row} style={{ gridTemplateColumns: output.tracks }} data-on={key === selected}>
                  <Cells row={row} />
                </li>
              );
            })}
            {extraRows.map((row) => (
              <li key={`extra-${row.key}`} className={styles.row} style={{ gridTemplateColumns: output.tracks }}>
                <Cells row={row} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Head({ title, note, table }: { title: string; note?: string; table: { columns: string[]; tracks: string } }) {
  return (
    <div className={styles.head}>
      <div>
        <h2>{title}</h2>
        {note && <span>{note}</span>}
      </div>
      <div className={styles.columns} style={{ gridTemplateColumns: table.tracks }}>
        {table.columns.map((column) => <span key={column}>{column}</span>)}
      </div>
    </div>
  );
}

function Cells({ row }: { row: MapRow }) {
  return row.cells.map((cell, i) => <span key={i}>{cell ?? <i>NULL</i>}</span>);
}
