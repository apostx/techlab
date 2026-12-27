import type { ReactNode } from 'react';
import type { MapLayout } from './mapLines';
import { AlignedOutput, MapFrame, SourceCard, Station, WithTrace, type MapTable, type OutputRow, type OutputTable, type TraceText } from './MapFrame';
import { traceLines } from './traceLines';

const LAYOUT: MapLayout = { cards: [27, 37, 24], gap: 6 };

interface Props {
  source: MapTable & { instruction: string; rowLabel: string };
  /** The step in the middle that handles each source row, such as a database or a check. */
  station: { title: string; note: string; content: ReactNode };
  output: OutputTable<OutputRow>;
  selected: number | null;
  onSelect: (key: number) => void;
  trace: TraceText;
  layout?: MapLayout;
}

/** Follows one row into a step that handles all rows, and shows what this step does with it and what comes out. */
export function StationMap({ source, station, output, selected, onSelect, trace, layout = LAYOUT }: Props) {
  function draw(key: number, width: number) {
    const row = source.rows.findIndex((candidate) => candidate.key === key);
    if (row < 0) return null;
    const result = output.rows.find((candidate) => candidate.key === key);
    // All lines enter and leave the station at the same height.
    return traceLines({ width, layout, row, target: 1, arrival: !result ? 'nothing' : result.notice ? 'notice' : 'data' });
  }

  return (
    <MapFrame layout={layout} rows={Math.max(source.rows.length, 3)} selected={selected} onSelect={onSelect} draw={draw}>
      {({ wide, select }) => (
        <>
          <SourceCard table={source} selected={selected} onSelect={select} inlineTrace={wide ? undefined : trace.text} />
          <WithTrace trace={wide ? trace : null}>
            <Station title={station.title} note={station.note}>{station.content}</Station>
          </WithTrace>
          <AlignedOutput table={output} sources={source.rows} selected={selected} wide={wide} />
        </>
      )}
    </MapFrame>
  );
}
