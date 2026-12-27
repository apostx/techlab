import { describe, expect, it } from 'vitest';
import { parseProgress } from './progress';

describe('parseProgress', () => {
  it('starts empty when nothing usable is saved', () => {
    for (const raw of [null, '', 'not json', '[]', '"text"', 'null']) expect(parseProgress(raw)).toEqual({});
  });

  it('keeps valid values and replaces invalid ones', () => {
    const raw = JSON.stringify({
      'database/missing-orders': { draft: 'SELECT 1;', lastRun: 7, hintsShown: 2, checksPassed: -1, checksTotal: 5, solved: 'yes', usedAt: 'today' },
      broken: 'text',
    });
    expect(parseProgress(raw)).toEqual({
      'database/missing-orders': { draft: 'SELECT 1;', lastRun: undefined, hintsShown: 2, checksPassed: 0, checksTotal: 5, solved: false, explanationOpen: false, usedAt: 0 },
    });
  });
});
