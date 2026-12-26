import type { ReactNode } from 'react';
import { MapCard, MapFrame, MapMessage, PlainRow, SourceCard, WithTrace, type MapRow, type MapTable, type TraceText } from '../../../platform/components/MapFrame';
import { JOIN_LAYOUT, joinLines, type Arrival } from './joinLines';

interface SourceRow extends MapRow {
  /** Key of the output row for the group of this row. Null if the output has none. */
  group: number | null;
  arrival: Arrival;
}

interface PartRow extends MapRow {
  /** Key of the source row that this row belongs to. */
  owner: number;
}

interface Props {
  source: MapTable<SourceRow> & { instruction: string; rowLabel: string };
  parts: MapTable<PartRow>;
  output: MapTable & {
    summary: string;
    /** Shown in place of the rows, for example while loading. */
    message?: ReactNode;
  };
  selected: number | null;
  onSelect: (key: number) => void;
  trace: TraceText;
}

/** Follows one row from a source table, through all rows that belong to it, into the result of its group. */
export function JoinMap({ source, parts, output, selected, onSelect, trace }: Props) {
  const selectedRow = source.rows.find((row) => row.key === selected);

  function draw(key: number, width: number) {
    const row = source.rows.findIndex((candidate) => candidate.key === key);
    if (row < 0) return null;
    const { group, arrival } = source.rows[row]!;
    const target = output.rows.findIndex((candidate) => candidate.key === group);
    return joinLines({ width, row, parts: parts.rows.flatMap(({ owner }, i) => (owner === key ? [i] : [])), group: target < 0 ? null : target, arrival });
  }

  return (
    <MapFrame layout={JOIN_LAYOUT} rows={Math.max(source.rows.length, parts.rows.length)} selected={selected} onSelect={onSelect} draw={draw}>
      {({ wide, select }) => (
        <>
          <SourceCard table={source} selected={selected} onSelect={select} inlineTrace={wide ? undefined : trace.text} />
          <MapCard table={parts}>
            <ul>
              {parts.rows.map((row) => <PlainRow key={row.key} row={row} tracks={parts.tracks} on={row.owner === selected} />)}
            </ul>
          </MapCard>
          <WithTrace trace={wide ? trace : null}>
            <MapCard table={output} note={output.summary}>
              {output.message ? (
                <MapMessage>{output.message}</MapMessage>
              ) : (
                <ul>
                  {output.rows.map((row) => <PlainRow key={row.key} row={row} tracks={output.tracks} on={selectedRow?.group === row.key} />)}
                </ul>
              )}
            </MapCard>
          </WithTrace>
        </>
      )}
    </MapFrame>
  );
}
