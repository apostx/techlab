import { cardEdges, curve, rowMiddle, type MapDrawing, type MapLayout } from '../../../platform/components/mapLines';

export const JOIN_LAYOUT: MapLayout = { cards: [26, 30, 30], gap: 7 };

/**
 * How often a source row counts in the result of its group:
 * - each: once for every row that belongs to it
 * - once: a single time
 * - nothing: not at all
 * - other: by another amount
 * - unknown: the query returned no usable report
 */
export type Arrival = 'each' | 'once' | 'nothing' | 'other' | 'unknown';

interface Join {
  width: number;
  /** Index of the source row. */
  row: number;
  /** Indexes of the rows that belong to it. */
  parts: number[];
  /** Index of the output row of its group. */
  group: number | null;
  arrival: Arrival;
}

/** Lines that arrive in the same row stay apart, so that they can be counted. */
const LINE_DISTANCE = 11;

export function joinLines({ width, row, parts, group, arrival }: Join): MapDrawing {
  const { sourceEnd, middleStart, middleEnd, outputStart } = cardEdges(JOIN_LAYOUT, width);
  const start = { x: sourceEnd, y: rowMiddle(row) };
  const first = parts.map((part) => ({ d: curve(start, { x: middleStart, y: rowMiddle(part) }) }));
  if (group === null || parts.length === 0 || arrival === 'unknown') return { paths: first, point: null };

  const goal = { x: outputStart, y: rowMiddle(group) };
  if (arrival === 'each' || (arrival === 'once' && parts.length === 1)) {
    const arriving = parts.map((part, i) => ({
      d: curve({ x: middleEnd, y: rowMiddle(part) }, { x: goal.x, y: goal.y + (i - (parts.length - 1) / 2) * LINE_DISTANCE }),
      later: true,
    }));
    return { paths: [...first, ...arriving], point: null };
  }

  // The rows meet in one point before anything reaches the output.
  const point = { x: Math.round(middleEnd + (outputStart - middleEnd) * 0.45), y: parts.reduce((sum, part) => sum + rowMiddle(part), 0) / parts.length };
  const meeting = parts.map((part) => ({ d: curve({ x: middleEnd, y: rowMiddle(part) }, point), later: true }));
  if (arrival === 'nothing') return { paths: [...first, ...meeting], point };
  return { paths: [...first, ...meeting, { d: curve(point, goal), later: true, dotted: arrival === 'other' }], point };
}
