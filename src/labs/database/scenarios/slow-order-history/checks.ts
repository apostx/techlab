import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import { plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import { SECOND_DATA, VISIBLE_DATA, type ApiRequest, type DataSet } from './data';
import type { Measurement, MeasureOutcome } from './measure';

/** A page has 20 orders. This limit leaves space for other good solutions. */
const MAX_ROWS_READ = 100;
const MAX_INDEXES = 2;

export const count = (value: number) => value.toLocaleString('en-US');

export function checkMeasurements(data: DataSet, measurements: Measurement[], indexes: string[]): CheckResult[] {
  const all = data.requests.map((request, i) => ({ request, ...measurements[i]! }));
  const changed = all.find((entry) => !entry.sameResult);

  function readProblem(kind: ApiRequest['kind']): string | null {
    const worst = all.filter((entry) => entry.request.kind === kind).sort((a, b) => b.rowsRead - a.rowsRead)[0]!;
    if (worst.rowsRead <= MAX_ROWS_READ) return null;
    return `For “${worst.request.label}”, SQLite read ${count(worst.rowsRead)} rows to return ${count(worst.rowsReturned)}.`;
  }

  return [
    checkResult('results', 'The API returns the same orders as before', changed ? `The answer for “${changed.request.label}” changed.` : null, 'An index changes how the database finds rows, not which rows it finds.'),
    checkResult('first', `The first page reads at most ${MAX_ROWS_READ} rows`, readProblem('first'), 'This applies to small and large customers.'),
    checkResult('next', `The next page reads at most ${MAX_ROWS_READ} rows`, readProblem('next'), 'The database starts reading at the right order.'),
    checkResult(
      'writes',
      `A new order changes at most ${MAX_INDEXES} indexes`,
      indexes.length > MAX_INDEXES ? `The table has ${indexes.length} indexes. SQLite must update all of them for every new order.` : null,
      indexes.length === 0 ? 'The table has no index yet.' : `The table has ${plural(indexes.length, 'index', 'indexes')}.`,
    ),
  ];
}

/** All acceptance checks for one run of the learner's script on both data sets. */
export function checkSolution(visible: MeasureOutcome & { ok: true }, second: MeasureOutcome): CheckResult[] {
  return withSecondCheck(checkMeasurements(VISIBLE_DATA, visible.measurements, visible.indexes), {
    title: 'The same indexes work for other customers',
    success: `The API stays fast with ${count(SECOND_DATA.orders)} orders of other customers.`,
    findProblem: () => (second.ok ? firstFailure(checkMeasurements(SECOND_DATA, second.measurements, second.indexes), 'other orders and customers') : `SQLite: ${second.error}`),
  });
}
