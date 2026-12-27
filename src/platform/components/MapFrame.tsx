import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gridStyle, HEAD, ROW, type MapDrawing, type MapLayout } from './mapLines';
import styles from './MapFrame.module.css';

/** Below this width the lines have no space. The trace then opens under the selected row. */
const WIDE = 1080;
const TRAIL_LENGTH = 3;

/** Says in words what the lines show for the selected row. */
export interface TraceText {
  title: string;
  text: string;
}

interface Props {
  layout: MapLayout;
  /** Rows of the longest table. The lines need this height. */
  rows: number;
  selected: number | null;
  onSelect: (key: number) => void;
  /** Draws the way of one source row, or returns null if the row does not exist. */
  draw: (key: number, width: number) => MapDrawing | null;
  children: (state: { wide: boolean; select: (key: number) => void }) => ReactNode;
}

/**
 * The space for three cards and the lines between them.
 * Lines appear only for rows that the learner selects, so the map never points at the problem by itself.
 * The last selected rows stay visible as a pale trail.
 */
export function MapFrame({ layout, rows, selected, onSelect, draw, children }: Props) {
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
  const drawn = !wide || selected === null ? [] : [...trail.filter((key) => key !== selected), selected].flatMap((key) => {
    const drawing = draw(key, width);
    return drawing ? [{ key, current: key === selected, ...drawing }] : [];
  });

  const size = { '--head': `${HEAD}px`, '--row': `${ROW}px`, ...gridStyle(layout) } as CSSProperties;

  return (
    <div ref={host} className={styles.map} data-wide={wide} style={size}>
      {wide && (
        <svg className={styles.lines} aria-hidden="true" height={HEAD + ROW * rows}>
          {drawn.map(({ key, current, paths, point }) => (
            // A new key starts the drawing again when the way of the data changes.
            <g key={`${key}-${current}-${paths.map(({ dotted }) => (dotted ? 'd' : 's')).join('')}`} data-current={current}>
              {paths.map(({ d, dotted = false, later = false }) => <path key={d} d={d} data-dotted={dotted} data-later={later} pathLength={dotted ? undefined : 1} />)}
              {point && <circle cx={point.x} cy={point.y} r="7" />}
            </g>
          ))}
        </svg>
      )}
      {children({ wide, select })}
    </div>
  );
}

export interface MapRow {
  key: number;
  cells: ReactNode[];
}

export interface MapTable<Row = MapRow> {
  title: string;
  columns: string[];
  /** CSS grid tracks, one for each column. */
  tracks: string;
  rows: Row[];
}

/** One table on the map. The rows are the children. */
export function MapCard({ table, note, children }: { table: Omit<MapTable, 'rows'>; note?: string; children: ReactNode }) {
  return (
    <section className={styles.card} aria-label={table.title}>
      <div className={styles.head}>
        <div>
          <h2>{table.title}</h2>
          {note && <span>{note}</span>}
        </div>
        <div className={styles.columns} style={{ gridTemplateColumns: table.tracks }}>
          {table.columns.map((column) => <span key={column}>{column}</span>)}
        </div>
      </div>
      {children}
    </section>
  );
}

interface SourceCardProps {
  table: MapTable & { instruction: string; rowLabel: string };
  selected: number | null;
  onSelect: (key: number) => void;
  /** Shown under the selected row when there is no space for lines. */
  inlineTrace?: string;
}

/** The table in which the learner selects a row. */
export function SourceCard({ table, selected, onSelect, inlineTrace }: SourceCardProps) {
  return (
    <MapCard table={table} note={table.instruction}>
      <ul>
        {table.rows.map((row) => (
          <li key={row.key}>
            <button type="button" className={styles.row} style={{ gridTemplateColumns: table.tracks }} aria-pressed={row.key === selected} onClick={() => onSelect(row.key)}>
              <span className="hidden">{table.rowLabel}</span>
              <Cells row={row} />
            </button>
            {inlineTrace && row.key === selected && <p className={styles.inlineTrace} aria-live="polite">{inlineTrace}</p>}
          </li>
        ))}
      </ul>
    </MapCard>
  );
}

export function PlainRow({ row, tracks, on = false }: { row: MapRow; tracks: string; on?: boolean }) {
  return (
    <li className={styles.row} style={{ gridTemplateColumns: tracks }} data-on={on}>
      <Cells row={row} />
    </li>
  );
}

export interface OutputRow extends MapRow {
  /** The row is an answer without the data, such as a refusal. */
  notice?: boolean;
}

export interface OutputTable<Row = MapRow> extends MapTable<Row> {
  summary: string;
  /** Shown in place of the rows, for example while loading. */
  message?: ReactNode;
}

/** The output table. Each row stands next to the source row with the same key. */
export function AlignedOutput({ table, sources, selected, wide }: { table: OutputTable<OutputRow>; sources: MapRow[]; selected: number | null; wide: boolean }) {
  const rows = new Map(table.rows.map((row) => [row.key, row]));
  const sourceKeys = new Set(sources.map((row) => row.key));
  return (
    <MapCard table={table} note={table.summary}>
      {table.message ? (
        <MapMessage>{table.message}</MapMessage>
      ) : (
        <ul>
          {sources.map(({ key }) => {
            const row = rows.get(key);
            if (row) return <PlainRow key={key} row={row} tracks={table.tracks} on={key === selected} />;
            // A gap means that the source row did not arrive.
            return wide && <li key={key} className={styles.gap} aria-hidden="true" />;
          })}
          {table.rows.filter((row) => !sourceKeys.has(row.key)).map((row) => <PlainRow key={`extra-${row.key}`} row={row} tracks={table.tracks} />)}
        </ul>
      )}
    </MapCard>
  );
}

export const MapMessage = ({ children }: { children: ReactNode }) => <div className={styles.message}>{children}</div>;

/** A card with the trace text below it. */
export function WithTrace({ trace, children }: { trace: TraceText | null; children: ReactNode }) {
  return (
    <div className={styles.stack}>
      {children}
      {trace && (
        <p className={styles.trace} aria-live="polite">
          <strong>{trace.title}</strong>
          {trace.text}
        </p>
      )}
    </div>
  );
}

function Cells({ row }: { row: MapRow }) {
  return row.cells.map((cell, i) => <span key={i}>{cell ?? <i>NULL</i>}</span>);
}

/** A step on the map that is not a table. */
export function Station({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.stationHead}>
        <h2>{title}</h2>
        <span>{note}</span>
      </div>
      <div className={styles.station}>{children}</div>
    </section>
  );
}
