import { AlignedOutput, MapCard, MapFrame, PlainRow, SourceCard, WithTrace, type MapRow, type MapTable, type OutputRow, type OutputTable, type TraceText } from './MapFrame';
import type { MapLayout } from './mapLines';
import { TRACE_LAYOUT, traceLines } from './traceLines';

export interface SourceRow extends MapRow {
  /** Key of the lookup row that this row points to. */
  ref: number | null;
}

interface Props {
  source: MapTable<SourceRow> & { instruction: string; rowLabel: string };
  lookup: MapTable;
  output: OutputTable<OutputRow>;
  selected: number | null;
  onSelect: (key: number) => void;
  trace: TraceText;
  layout?: MapLayout;
}

/** Follows one row from a source table, through the table it points to, into the output. */
export function TraceMap({ source, lookup, output, selected, onSelect, trace, layout = TRACE_LAYOUT }: Props) {
  const outputRows = new Map(output.rows.map((row) => [row.key, row]));
  const selectedRow = source.rows.find((row) => row.key === selected);

  function draw(key: number, width: number) {
    const row = source.rows.findIndex((candidate) => candidate.key === key);
    if (row < 0) return null;
    const target = lookup.rows.findIndex((candidate) => candidate.key === source.rows[row]!.ref);
    const result = outputRows.get(key);
    const arrival = !result ? 'nothing' : result.notice ? 'notice' : 'data';
    return traceLines({ width, layout, row, target: target < 0 ? null : target, arrival });
  }

  return (
    <MapFrame layout={layout} rows={Math.max(source.rows.length, lookup.rows.length)} selected={selected} onSelect={onSelect} draw={draw}>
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
          <AlignedOutput table={output} sources={source.rows} selected={selected} wide={wide} />
        </>
      )}
    </MapFrame>
  );
}
