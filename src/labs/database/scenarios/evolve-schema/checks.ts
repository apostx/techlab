import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import { list, plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import { asNumber, euros } from '../../report';
import { PHASES, SECOND_DATA, type Order } from './data';
import type { MigrationOutcome, PhaseResult } from './migrate';

const show = (total: number | null) => (total === null ? 'no total' : euros(total));

/** Orders that a list shows with a wrong total, or not at all. */
export function findWrongOrders({ requests, expected }: PhaseResult) {
  return requests.filter(({ action, error }) => action === 'read' && !error).flatMap(({ version, orders }) =>
    expected.flatMap((order) => {
      const rows = orders.filter((row) => row.customer === order.customer);
      if (rows.length !== 1) return [{ version, order, problem: rows.length === 0 ? 'does not show the order' : `shows ${plural(rows.length, 'time')} the order` }];
      const total = asNumber(rows[0]!.total ?? null);
      return isSame(total, order.total) ? [] : [{ version, order, problem: `shows ${show(total)} instead of ${show(order.total)} for the order` }];
    }),
  );
}

/** The app divides by 100, so the totals must be equal without rounding. */
const isSame = (a: number | null, b: Order['total']) => a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-6);

function findStop(phases: PhaseResult[]): string | null {
  const last = phases.length - 1;
  const error = phases[last]!.stepError;
  return error ? `Step ${PHASES[last]!.step} failed, so the release stopped: ${error}.` : null;
}

const first = (phases: PhaseResult[], problem: (phase: PhaseResult) => string | null) =>
  phases.reduce<string | null>((found, phase, i) => {
    const text = found ? null : problem(phase);
    return found ?? (text && `Phase ${i + 1}: ${text}`);
  }, null);

function findSchemaProblem(phases: PhaseResult[]): string | null {
  const stop = findStop(phases);
  if (stop) return 'The release did not reach its end.';
  const { columns, rows } = phases.at(-1)!.table;
  if (columns.includes('total')) return 'The table still has the column total.';
  const missing = ['id', 'customer', 'total_cents'].filter((name) => !columns.includes(name));
  if (missing.length > 0) return `The table has no column ${list(missing)}.`;
  const [customer, cents] = [columns.indexOf('customer'), columns.indexOf('total_cents')];
  const broken = rows.find((row) => row[cents] !== null && !Number.isInteger(row[cents]));
  return broken ? `For the order of ${broken[customer]}, total_cents is ${broken[cents]}. This is not a whole number.` : null;
}

/** Uses the answers of the app and the table at the end. The script itself is never read. */
export function checkPhases(phases: PhaseResult[]): CheckResult[] {
  return [
    checkResult(
      'works',
      'The app works in every phase',
      findStop(phases) ?? first(phases, ({ requests }) => {
        const failed = requests.find((request) => request.error);
        return failed ? `${failed.version} cannot ${failed.action === 'save' ? 'save an order' : 'read the orders'}: ${failed.error}.` : null;
      }),
      'All running versions could save and read orders.',
    ),
    checkResult(
      'totals',
      'Every order keeps its total',
      first(phases, (phase) => {
        const [wrong] = findWrongOrders(phase);
        return wrong ? `${wrong.version} ${wrong.problem} of ${wrong.order.customer}.` : null;
      }),
      'Each version showed all orders, with the right totals.',
    ),
    checkResult('schema', 'At the end, only whole cents are left', findSchemaProblem(phases), 'The column total is gone, and total_cents has only whole numbers.'),
  ];
}

/** All acceptance checks for one run of the learner's script on both data sets. */
export function checkSolution(visible: PhaseResult[], second: MigrationOutcome): CheckResult[] {
  return withSecondCheck(checkPhases(visible), {
    title: 'The same steps work for other orders',
    success: `${SECOND_DATA.existing.length + SECOND_DATA.incoming.length} other orders kept their totals.`,
    findProblem: () => (second.ok ? firstFailure(checkPhases(second.phases), 'other orders') : second.error),
  });
}
