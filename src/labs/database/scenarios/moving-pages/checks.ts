import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import { list } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import { PAGE_SIZE, readOrders, SECOND_DATA, sortOrders, type DataSet, type Event, type Order } from './data';

/** One event with the state of the list after it. */
export interface Step {
  event: Event;
  /** Counts only the loaded pages. Null for other events. */
  page: number | null;
  answer: ServerAnswer;
  /** The orders that the app received. */
  received: Order[];
  /** All open orders at this moment, the newest first. */
  open: Order[];
  /** Orders in the answer that the app already showed before. */
  repeated: Order[];
}

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  const shown = new Set<number>();
  let page = 0;
  return data.events.map((event, i) => {
    const answer = answers[i]!;
    const received = event === 'load' ? readOrders(answer.body) : [];
    const repeated = received.filter(({ id }, n) => shown.has(id) || received.findIndex((other) => other.id === id) < n);
    for (const { id } of received) shown.add(id);
    return { event, page: event === 'load' ? ++page : null, answer, received, repeated, open: sortOrders(answer.state!.orders as unknown as Order[]) };
  });
}

const clock = ({ time }: Order) => time.slice(11);
const numbers = (orders: Order[]) => `${orders.length === 1 ? 'Order' : 'Orders'} ${list(orders.map(({ id }) => String(id)))}`;

function findBadPage({ page, answer }: Step): string | null {
  if (answer.error) return `Page ${page} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
  if (answer.status !== 200) return `The app got ${answer.status === null ? 'no answer' : `status ${answer.status}`} for page ${page}.`;
  return null;
}

/** Looks only at the orders that the app received. The code itself is never read. */
export function checkSteps(data: DataSet, steps: Step[]): CheckResult[] {
  const pages = steps.filter(({ page }) => page !== null);
  const received = pages.flatMap((step) => step.received);
  // Orders that arrive or disappear while somebody scrolls can be on the list or not.
  const cancelled = data.events.flatMap((event) => (typeof event === 'object' && 'cancelled' in event ? [event.cancelled] : []));
  const always = sortOrders(data.orders.filter(({ id }) => !cancelled.includes(id)));
  const missing = always.filter(({ id }) => !received.some((order) => order.id === id));
  const newest = sortOrders(data.orders).slice(0, PAGE_SIZE);
  const wrongPlace = received.findIndex((order, i) => i > 0 && order.time > received[i - 1]!.time);

  return [
    checkResult(
      'first',
      'The list starts with the newest orders',
      findFirst(pages, findBadPage) ?? (newest.every(({ time }, i) => pages[0]!.received[i]?.time === time) ? null : `Page 1 does not show the ${PAGE_SIZE} newest orders.`),
      `Page 1 has the ${PAGE_SIZE} newest orders.`,
    ),
    checkResult('missing', 'No order is left out', missing.length > 0 ? `${numbers(missing)} ${missing.length === 1 ? 'was' : 'were'} open all the time, but the app never received ${missing.length === 1 ? 'it' : 'them'}.` : null, 'Every order that stayed open was on one of the pages.'),
    checkResult('twice', 'No order appears twice', findFirst(pages, ({ page, repeated }) => (repeated.length > 0 ? `${numbers(repeated)} on page ${page} ${repeated.length === 1 ? 'was' : 'were'} already on the list.` : null)), 'The app received each order only once.'),
    checkResult('order', 'The list goes from new to old', wrongPlace > 0 ? `Order ${received[wrongPlace]!.id} from ${clock(received[wrongPlace]!)} comes after order ${received[wrongPlace - 1]!.id} from ${clock(received[wrongPlace - 1]!)}.` : null, 'No order comes after an older one.'),
    checkResult('size', 'The app loads the list in small pages', findFirst(pages, ({ page, received: orders }) => (orders.length > PAGE_SIZE ? `Page ${page} has ${orders.length} orders. The app wants ${PAGE_SIZE}.` : null)), `No page has more than ${PAGE_SIZE} orders.`),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(data: DataSet, visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(data, visible), {
    title: 'The same code works for another list',
    success: 'Nothing was lost in a list with many orders at the same time.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(SECOND_DATA, readSteps(SECOND_DATA, second.answers)), 'other orders and changes') : second.error),
  });
}
