import type { ReactNode } from 'react';
import { Gap, MapCard, MapFrame, MapMessage, PlainRow, SourceCard, WithTrace, type MapRow, type MapTable, type TraceText } from './MapFrame';
import { TRACE_LAYOUT, traceLines } from './traceLines';

export interface SourceRow extends MapRow {
  /** Key of the lookup row that this row points to. */
  ref: number | null;
}

export interface OutputRow extends MapRow {
  /** The row is an answer without the data, such as a refusal. */
  notice?: boolean;
}

interface Props {
  source: MapTable<SourceRow> & { instruction: string; rowLabel: string };
  lookup: MapTable;
  output: MapTable<OutputRow> & {
    summary: string;
    /** Shown in place of the rows, for example while loading. */
    message?: ReactNode;
  };
  selected: number | null;
  onSelect: (key: number) => void;
  trace: TraceText;
}

/** Follows one row from a source table, through the table it points to, into the output. */
export function TraceMap({ source, lookup, output, selected, onSelect, trace }: Props) {
  const outputRows = new Map(output.rows.map((row) => [row.key, row]));
  const sourceKeys = new Set(source.rows.map((row) => row.key));
  const extraRows = output.rows.filter((row) => !sourceKeys.has(row.key));
  const selectedRow = source.rows.find((row) => row.key === selected);

  function draw(key: number, width: number) {
    const row = source.rows.findIndex((candidate) => candidate.key === key);
    if (row < 0) return null;
    const target = lookup.rows.findIndex((candidate) => candidate.key === source.rows[row]!.ref);
    const result = outputRows.get(key);
    const arrival = !result ? 'nothing' : result.notice ? 'notice' : 'data';
    return traceLines({ width, row, target: target < 0 ? null : target, arrival });
  }

  return (
    <MapFrame layout={TRACE_LAYOUT} rows={source.rows.length} selected={selected} onSelect={onSelect} draw={draw}>
      {({ wide, select }) => (
        <>
          <SourceCard table={source} selected={selected} onSelect={select} inlineTrace={wide ? undefined : trace.text} />
          <WithTrace trace={wide ? trace : null}>
            <MapCard table={lookup}>
              <ul>
                {lookup.rows.map((row) => <PlainRow key={row.key} row={row} tracks={lookup.tracks} on={selectedRow?.ref === row.key} />)}
              </ul>
            </MapCard>
          </WithTrace>
          <MapCard table={output} note={output.summary}>
            {output.message ? (
              <MapMessage>{output.message}</MapMessage>
            ) : (
              <ul>
                {/* Each output row stands next to its source row. A gap means that the source row did not arrive. */}
                {source.rows.map(({ key }) => {
                  const row = outputRows.get(key);
                  return row ? <PlainRow key={key} row={row} tracks={output.tracks} on={key === selected} /> : wide && <Gap key={key} />;
                })}
                {extraRows.map((row) => <PlainRow key={`extra-${row.key}`} row={row} tracks={output.tracks} />)}
              </ul>
            )}
          </MapCard>
        </>
      )}
    </MapFrame>
  );
}
