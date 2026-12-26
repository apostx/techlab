import type { CSSProperties } from 'react';

/** Sizes that the lines and the cards share, in px. */
export const HEAD = 82;
export const ROW = 44;

/** Widths of the three cards and of the space between them, in percent of the map. */
export interface MapLayout {
  cards: [number, number, number];
  gap: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface MapPath {
  d: string;
  dotted?: boolean;
  /** Drawn after the other paths, because the data takes this way later. */
  later?: boolean;
}

export interface MapDrawing {
  paths: MapPath[];
  /** Where the path of the data stops, or where several paths meet. */
  point: Point | null;
}

export const gridStyle = ({ cards, gap }: MapLayout) => ({ '--cards': cards.map((width) => `${width}%`).join(' '), '--gap': `${gap}%` }) as CSSProperties;

/** Horizontal position of the card edges, in px. */
export function cardEdges({ cards: [source, middle], gap }: MapLayout, width: number) {
  const at = (percent: number) => Math.round((percent / 100) * width);
  return {
    sourceEnd: at(source),
    middleStart: at(source + gap),
    middleEnd: at(source + gap + middle),
    outputStart: at(source + gap + middle + gap),
  };
}

export const rowMiddle = (index: number) => HEAD + ROW * index + ROW / 2;

export function curve(from: Point, to: Point): string {
  const middle = (from.x + to.x) / 2;
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
}
