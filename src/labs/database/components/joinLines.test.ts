import { describe, expect, it } from 'vitest';
import { rowMiddle as y } from '../../../platform/components/mapLines';
import { joinLines } from './joinLines';

const draw = (arrival: Parameters<typeof joinLines>[0]['arrival'], parts = [1, 2, 3]) => joinLines({ width: 1000, row: 1, parts, group: 0, arrival });
const ends = (arrival: Parameters<typeof draw>[0], parts?: number[]) => draw(arrival, parts).paths.filter(({ d }) => / 700 [\d.]+$/.test(d));

describe('joinLines', () => {
  it('leads from the source row to each of its rows', () => {
    expect(draw('unknown').paths.map(({ d }) => d)).toEqual([1, 2, 3].map((part) => `M260 ${y(1)}C295 ${y(1)} 295 ${y(part)} 330 ${y(part)}`));
  });

  it('shows as many arriving lines as the row counts', () => {
    expect(ends('each')).toHaveLength(3);
    expect(new Set(ends('each').map(({ d }) => d.split(' ').at(-1))).size).toBe(3);
    expect(ends('once')).toHaveLength(1);
    expect(ends('nothing')).toHaveLength(0);
    expect(ends('other')).toMatchObject([{ dotted: true }]);
  });

  it('lets several rows meet, but not a single one', () => {
    expect(draw('once').point).toMatchObject({ y: y(2) });
    expect(draw('once', [4]).point).toBeNull();
    expect(draw('nothing', [4]).point).not.toBeNull();
  });
});
