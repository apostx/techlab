import { describe, expect, it } from 'vitest';
import { HEAD, ROW, traceLines } from './traceLines';

const y = (row: number) => HEAD + ROW * row + ROW / 2;

describe('traceLines', () => {
  it('draws two curves through the lookup row when the source row arrives', () => {
    const { paths, end } = traceLines({ width: 1000, row: 4, target: 1, arrival: 'data' });
    expect(paths.map((path) => path.d)).toEqual([
      `M330 ${y(4)}C370 ${y(4)} 370 ${y(1)} 410 ${y(1)}`,
      `M610 ${y(1)}C650 ${y(1)} 650 ${y(4)} 690 ${y(4)}`,
    ]);
    expect(end).toBeNull();
  });

  it('stops at the lookup row when the source row does not arrive', () => {
    expect(traceLines({ width: 1000, row: 0, target: 0, arrival: 'nothing' }).paths).toHaveLength(1);
  });

  it('stops the data at the lookup row when only a notice arrives', () => {
    const refused = traceLines({ width: 1000, row: 4, target: 1, arrival: 'notice' });
    expect(refused.end).toEqual({ x: 624, y: y(1) });
    expect(refused.paths.map((path) => path.dotted)).toEqual([false, true]);
  });

  it('shows an open end without a lookup row, and a dotted line only if the row arrives', () => {
    const missing = traceLines({ width: 1000, row: 3, target: null, arrival: 'nothing' });
    expect(missing.end).toEqual({ x: 370, y: y(3) });
    expect(missing.paths.map((path) => path.dotted)).toEqual([false]);
    expect(traceLines({ width: 1000, row: 3, target: null, arrival: 'data' }).paths.map((path) => path.dotted)).toEqual([false, true]);
  });
});
