/** Sizes that the lines and the cards share, in px. */
export const HEAD = 82;
export const ROW = 44;

/** Horizontal position of the card edges, as parts of the map width. Same numbers as in TraceMap.module.css. */
const EDGE = { sourceEnd: 0.33, lookupStart: 0.41, lookupEnd: 0.61, outputStart: 0.69 };

interface Point {
  x: number;
  y: number;
}

export interface TraceLines {
  paths: { d: string; dotted: boolean }[];
  /** Where the path stops, when the source row points to nothing. */
  end: Point | null;
}

const rowMiddle = (index: number) => HEAD + ROW * index + ROW / 2;

function curve(from: Point, to: Point): string {
  const middle = (from.x + to.x) / 2;
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
}

export function traceLines({ width, row, target, arrives }: { width: number; row: number; target: number | null; arrives: boolean }): TraceLines {
  const at = (part: number) => Math.round(part * width);
  const y = rowMiddle(row);
  const start = { x: at(EDGE.sourceEnd), y };
  const arrival = { x: at(EDGE.outputStart), y };

  if (target === null) {
    const end = { x: Math.round((start.x + at(EDGE.lookupStart)) / 2), y };
    return {
      paths: [
        { d: `M${start.x} ${y}H${end.x - 7}`, dotted: false },
        ...(arrives ? [{ d: `M${end.x + 14} ${y}H${arrival.x}`, dotted: true }] : []),
      ],
      end,
    };
  }

  const lookupY = rowMiddle(target);
  return {
    paths: [
      { d: curve(start, { x: at(EDGE.lookupStart), y: lookupY }), dotted: false },
      ...(arrives ? [{ d: curve({ x: at(EDGE.lookupEnd), y: lookupY }, arrival), dotted: false }] : []),
    ],
    end: null,
  };
}
