/** Sizes that the lines and the cards share, in px. */
export const HEAD = 82;
export const ROW = 44;

/** Horizontal position of the card edges, as parts of the map width. Same numbers as in TraceMap.module.css. */
const EDGE = { sourceEnd: 0.33, lookupStart: 0.41, lookupEnd: 0.61, outputStart: 0.69 };

interface Point {
  x: number;
  y: number;
}

/**
 * What reaches the output for a source row:
 * - data: a result with the data of the row
 * - notice: an answer without the data, such as a refusal
 * - nothing: no output row
 */
export type Arrival = 'data' | 'notice' | 'nothing';

export interface TraceLines {
  paths: { d: string; dotted: boolean }[];
  /** Where the path of the data stops before it reaches the output. */
  end: Point | null;
}

const rowMiddle = (index: number) => HEAD + ROW * index + ROW / 2;

function curve(from: Point, to: Point): string {
  const middle = (from.x + to.x) / 2;
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
}

interface Trace {
  width: number;
  /** Index of the source row. */
  row: number;
  /** Index of the lookup row that it points to. */
  target: number | null;
  arrival: Arrival;
}

export function traceLines({ width, row, target, arrival }: Trace): TraceLines {
  const at = (part: number) => Math.round(part * width);
  const start = { x: at(EDGE.sourceEnd), y: rowMiddle(row) };
  const goal = { x: at(EDGE.outputStart), y: rowMiddle(row) };

  if (target === null) {
    const end = { x: Math.round((start.x + at(EDGE.lookupStart)) / 2), y: start.y };
    return {
      paths: [
        { d: `M${start.x} ${start.y}H${end.x - 7}`, dotted: false },
        ...(arrival === 'nothing' ? [] : [{ d: `M${end.x + 14} ${start.y}H${goal.x}`, dotted: true }]),
      ],
      end,
    };
  }

  const y = rowMiddle(target);
  const first = { d: curve(start, { x: at(EDGE.lookupStart), y }), dotted: false };
  const leave = { x: at(EDGE.lookupEnd), y };
  if (arrival === 'nothing') return { paths: [first], end: null };
  if (arrival === 'data') return { paths: [first, { d: curve(leave, goal), dotted: false }], end: null };
  const end = { x: leave.x + 14, y };
  return { paths: [first, { d: curve({ x: end.x + 12, y }, goal), dotted: true }], end };
}
