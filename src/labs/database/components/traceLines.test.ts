import { describe, expect, it } from 'vitest';
import { HEAD, ROW, traceLines } from './traceLines';

const y = (row: number) => HEAD + ROW * row + ROW / 2;

describe('traceLines', () => {
  it('draws two curves through the lookup row when the source row arrives', () => {
    const { paths, end } = traceLines({ width: 1000, row: 4, target: 1, arrives: true });
    expect(paths.map((path) => path.d)).toEqual([
      `M330 ${y(4)}C370 ${y(4)} 370 ${y(1)} 410 ${y(1)}`,
      `M610 ${y(1)}C650 ${y(1)} 650 ${y(4)} 690 ${y(4)}`,
    ]);
    expect(end).toBeNull();
  });

  it('stops at the lookup row when the source row does not arrive', () => {
    expect(traceLines({ width: 1000, row: 0, target: 0, arrives: false }).paths).toHaveLength(1);
  });

  it('shows an open end without a lookup row, and a dotted line only if the row arrives', () => {
    const missing = traceLines({ width: 1000, row: 3, target: null, arrives: false });
    expect(missing.end).toEqual({ x: 370, y: y(3) });
    expect(missing.paths.map((path) => path.dotted)).toEqual([false]);
    expect(traceLines({ width: 1000, row: 3, target: null, arrives: true }).paths.map((path) => path.dotted)).toEqual([false, true]);
  });
});
