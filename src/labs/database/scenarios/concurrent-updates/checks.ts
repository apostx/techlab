import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer } from '../../../../platform/server/run';
import { plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import type { ConcurrentOutcome, ConcurrentRun, TimelineEvent } from '../../engine/concurrent';
import { SECOND_RUNS, type Order, type Run } from './data';

/** What became of one order. */
export interface Result {
  order: Order;
  answer: ServerAnswer;
  confirmed: boolean;
  /** Number of rows for this order. */
  saved: number;
}

export interface Finished {
  /** Such as "Run 3". */
  name: string;
  run: Run;
  timeline: TimelineEvent[];
  results: Result[];
  products: { id: number; before: number; sold: number; after: number }[];
}

export function readRun(run: Run, { timeline, answers, state }: ConcurrentRun, name: string): Finished {
  const orders = state.orders!;
  return {
    name,
    run,
    timeline,
    results: run.orders.map((order, i) => {
      const answer = answers[i]!;
      const saved = orders.filter((row) => row.customer === order.customer && row.product_id === order.product && row.quantity === order.quantity).length;
      return { order, answer, confirmed: answer.status !== null && answer.status < 400, saved };
    }),
    products: Object.entries(run.stock).map(([id, before]) => ({
      id: Number(id),
      before,
      sold: orders.filter((row) => row.product_id === Number(id)).reduce((sum, row) => sum + Number(row.quantity), 0),
      after: Number(state.products!.find((row) => row.id === Number(id))?.stock),
    })),
  };
}

const status = ({ status: code }: ServerAnswer) => (code === null ? 'no answer' : `status ${code}`);

function findAnswerProblem({ results }: Finished): string | null {
  for (const { order, answer, confirmed, saved } of results) {
    if (confirmed && saved === 0) return `${order.customer} got status ${answer.status}, but the order is not saved.`;
    if (saved > 1) return `The order of ${order.customer} is saved ${plural(saved, 'time')}.`;
    if (!confirmed && saved > 0) return `The order of ${order.customer} is saved, but the server sent ${status(answer)}.`;
  }
  return null;
}

const bowls = (count: number) => plural(count, 'bowl');

function findOversold({ products }: Finished): string | null {
  const product = products.find(({ before, sold }) => sold > before);
  return product ? `The shop had ${bowls(product.before)} and sold ${product.sold}.` : null;
}

function findWrongStock({ products }: Finished): string | null {
  const product = products.find(({ before, sold, after }) => after !== before - sold);
  return product ? `The shop had ${bowls(product.before)} and sold ${product.sold}, but the table says that ${product.after} ${product.after === 1 ? 'is' : 'are'} left.` : null;
}

/** An order may be refused only if the bowls that are left at the end are not enough for it. */
function findRefused({ products, results }: Finished): string | null {
  const refused = results.find(({ order, confirmed }) => {
    const { before, sold } = products.find(({ id }) => id === order.product)!;
    return !confirmed && order.quantity <= before - sold;
  });
  if (!refused) return null;
  const { order, answer } = refused;
  const reason = answer.error ? ` The server reported: ${answer.error.replace(/^Error: /, '')}.` : '';
  return `${order.customer} got ${status(answer)}, although there were enough bowls.${reason}`;
}

const PROBLEMS = [findOversold, findWrongStock, findRefused, findAnswerProblem];
export const findProblem = (finished: Finished) => PROBLEMS.reduce<string | null>((found, find) => found ?? find(finished), null);

/** Compares the orders, the stock and the answers at the end of each run. The code itself is never read. */
export function checkRuns(runs: Finished[]): CheckResult[] {
  const first = (find: (finished: Finished) => string | null) =>
    runs.reduce<string | null>((found, finished) => {
      const problem = found ? null : find(finished);
      return found ?? (problem && `${finished.name}: ${problem}`);
    }, null);
  return [
    checkResult('answers', 'Each confirmed order is saved once', first(findAnswerProblem), 'The answers and the saved orders are the same.'),
    checkResult('oversold', 'The shop never sells more than it has', first(findOversold), 'Nobody gets a confirmation for a bowl that does not exist.'),
    checkResult('stock', 'The stock is right after both orders', first(findWrongStock), 'It went down by the number of sold bowls.'),
    checkResult('refused', 'An order goes through if there is enough stock', first(findRefused), 'The server refuses only orders that are too large.'),
  ];
}

/** All acceptance checks for one run of the learner's code. */
export function checkSolution(visible: Finished[], second: ConcurrentOutcome): CheckResult[] {
  const other = second.ok ? second.cases.flatMap((runs, i) => runs.map((run) => readRun(SECOND_RUNS[i]!, run, 'Another run'))) : [];
  return withSecondCheck(checkRuns(visible), {
    title: 'The code is right at every point of interruption',
    success: `${other.length} other runs stopped each server at different statements, and all of them ended well.`,
    findProblem: () => (second.ok ? firstFailure(checkRuns(other), 'other numbers and interruptions') : second.error),
  });
}
