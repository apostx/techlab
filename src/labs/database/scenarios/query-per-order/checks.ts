import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import { plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import { ordersOf, SECOND_DATA, type DataSet, type OrderView } from './data';

/** The number of statements that one page may need, however many orders it shows. */
export const MAX_QUERIES = 3;

/** One opened page with its answer. */
export interface Page {
  day: string;
  expected: OrderView[];
  answer: ServerAnswer;
  /** The orders in the answer, or null if it is not a list. */
  orders: OrderView[] | null;
  /** All rows that the database returned for this page. */
  rows: number;
}

export const readPages = (data: DataSet, answers: ServerAnswer[]): Page[] =>
  data.days.map((day, i) => {
    const answer = answers[i]!;
    return { day, expected: ordersOf(data, day), answer, orders: answer.status === 200 ? readOrders(answer.body) : null, rows: answer.sql.reduce((sum, { rows }) => sum + rows, 0) };
  });

export const formatDay = (day: string) => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function readOrders(body: string | null): OrderView[] | null {
  try {
    const orders: unknown = JSON.parse(body ?? '');
    return Array.isArray(orders) && orders.every((order) => typeof order === 'object' && order !== null && Array.isArray(order.items ?? [])) ? orders : null;
  } catch {
    return null;
  }
}

function findWrongContent({ day, expected, answer, orders }: Page): string | null {
  const page = `The page of ${formatDay(day)}`;
  if (answer.error) return `${page} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
  if (!orders) return `${page} is not a list of orders any more.`;
  for (const { id, customer, items } of expected) {
    const found = orders.filter((order) => order.id === id);
    if (found.length === 0) return `${page} does not show order ${id}, which has ${items.length === 0 ? 'no items' : plural(items.length, 'item')}.`;
    if (found.length > 1) return `${page} shows order ${id} ${found.length} times.`;
    const order = found[0]!;
    if (order.customer !== customer) return `${page} does not show the right customer for order ${id}.`;
    const same = order.items?.length === items.length && items.every(({ product, quantity }, i) => order.items[i]?.product === product && order.items[i].quantity === quantity);
    if (!same) return `${page} does not show the right items for order ${id}.`;
  }
  if (orders.length > expected.length) return `${page} shows orders of another day.`;
  return orders.every((order, i) => order.id === expected[i]!.id) ? null : `${page} shows the orders in another sequence.`;
}

/** Counts what the server sent to the database. The code itself is never read. */
export function checkPages(pages: Page[]): CheckResult[] {
  return [
    checkResult('content', 'Each page shows the same orders as before', findFirst(pages, findWrongContent), 'Customers, items and their sequence are right.'),
    checkResult(
      'count',
      'A page needs at most three queries',
      findFirst(pages, ({ day, expected, answer }) => (answer.sql.length > MAX_QUERIES ? `For the ${plural(expected.length, 'order')} of ${formatDay(day)}, the server sent ${answer.sql.length} queries.` : null)),
      'The number of queries no longer depends on the number of orders.',
    ),
    checkResult(
      'rows',
      'The database returns only what the page needs',
      findFirst(pages, ({ day, expected, rows }) => {
        const needed = expected.reduce((sum, { items }) => sum + 2 + items.length, 0);
        return rows > needed ? `For ${formatDay(day)}, the database returned ${plural(rows, 'row')}. Orders, customers and items of this day are only ${plural(needed, 'row')}.` : null;
      }),
      'No query loads orders, customers or items of other days.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Page[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkPages(visible), {
    title: 'The same code works for a very busy day',
    success: 'A day with 40 orders also needs at most three queries.',
    findProblem: () => (second.ok ? firstFailure(checkPages(readPages(SECOND_DATA, second.answers)), 'other days and customers') : second.error),
  });
}
