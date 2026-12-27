import { cardEdges, curve, rowMiddle, type MapDrawing, type MapLayout } from './mapLines';

export const TRACE_LAYOUT: MapLayout = { cards: [33, 20, 31], gap: 8 };

/**
 * What reaches the output for a source row:
 * - data: a result with the data of the row
 * - notice: an answer without the data, such as a refusal
 * - nothing: no output row
 */
export type Arrival = 'data' | 'notice' | 'nothing';

interface Trace {
  width: number;
  layout?: MapLayout;
  /** Index of the source row. */
  row: number;
  /** Index of the lookup row that it points to. */
  target: number | null;
  arrival: Arrival;
}

export function traceLines({ width, layout = TRACE_LAYOUT, row, target, arrival }: Trace): MapDrawing {
  const { sourceEnd, middleStart, middleEnd, outputStart } = cardEdges(layout, width);
  const start = { x: sourceEnd, y: rowMiddle(row) };
  const goal = { x: outputStart, y: rowMiddle(row) };

  if (target === null) {
    const point = { x: Math.round((start.x + middleStart) / 2), y: start.y };
    const stop = { d: `M${start.x} ${start.y}H${point.x - 7}` };
    return { paths: arrival === 'nothing' ? [stop] : [stop, { d: `M${point.x + 14} ${start.y}H${goal.x}`, dotted: true }], point };
  }

  const y = rowMiddle(target);
  const first = { d: curve(start, { x: middleStart, y }) };
  const leave = { x: middleEnd, y };
  if (arrival === 'nothing') return { paths: [first], point: null };
  if (arrival === 'data') return { paths: [first, { d: curve(leave, goal), later: true }], point: null };
  const point = { x: leave.x + 14, y };
  return { paths: [first, { d: curve({ x: point.x + 12, y }, goal), dotted: true }], point };
}
