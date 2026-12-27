import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import { plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import type { SqlOutcome } from '../../engine/run';
import { cents, euros } from '../../report';
import { SECOND_DATA, type DataSet, type Message } from './data';

export interface Payment extends Message {
  id: number;
}

/** One message and what became of it. */
export interface Delivery {
  message: Message;
  /** It arrived after the script of the learner. */
  late: boolean;
  /** An earlier message has the same reference of the same provider. */
  repeated: boolean;
  /** Id of the row that belongs to this message. Null if there is none. */
  row: number | null;
}

export type Result = { ok: true; deliveries: Delivery[]; payments: Payment[] } | { ok: false; error: string };

const isSame = (a: Message, b: Message) => a.provider === b.provider && a.reference === b.reference && a.order === b.order && cents(a.amount) === cents(b.amount);

/**
 * Finds the row of each message. Rows of equal messages are given out in their order.
 * So the test data must have no payment in cash that is equal before and after the script.
 */
export function readResult(data: DataSet, outcome: SqlOutcome): Result {
  if (!outcome.ok) return { ok: false, error: `SQLite: ${outcome.error}` };
  const table = outcome.after.at(-1)!;
  if (!table.ok) return { ok: false, error: `The shop can no longer read its payments. SQLite: ${table.error}` };

  const payments = (table.result?.rows ?? []).map(([id, provider, reference, order, amount]) => ({ id, provider, reference, order, amount }) as Payment);
  const free = [...payments];
  const messages = [...data.before, ...data.after];
  const deliveries = messages.map((message, i) => {
    const index = free.findIndex((payment) => isSame(payment, message));
    const [payment] = index < 0 ? [] : free.splice(index, 1);
    return {
      message,
      late: i >= data.before.length,
      repeated: message.reference !== null && messages.slice(0, i).some((earlier) => isSame(earlier, message)),
      row: payment?.id ?? null,
    };
  });
  return { ok: true, deliveries, payments };
}

export const describe = ({ provider, reference, order, amount }: Message) =>
  `${reference ? `${provider} payment ${reference}` : `${provider} payment`} of ${euros(amount)} for order ${order}`;

function checkDeliveries(deliveries: Delivery[]): CheckResult[] {
  const saved = (message: Message) => deliveries.filter((delivery) => delivery.row !== null && isSame(delivery.message, message)).length;

  function findProblem(group: Delivery[]): string | null {
    const lost = group.find((delivery) => !delivery.repeated && delivery.row === null);
    if (lost) return `The ${describe(lost.message)} is not in the table${lost.late ? '. The database refused it' : ' any more'}.`;
    const twice = group.find((delivery) => delivery.repeated && delivery.row !== null);
    return twice ? `The ${describe(twice.message)} is saved ${plural(saved(twice.message), 'time')}.` : null;
  }

  const late = deliveries.filter((delivery) => delivery.late);
  return [
    checkResult('old', 'Every old payment is saved exactly once', findProblem(deliveries.filter((delivery) => !delivery.late)), 'The extra rows are gone, and all real payments are still there.'),
    checkResult('repeated', 'A repeated message adds no second row', findProblem(late.filter((delivery) => delivery.repeated)), 'The database refuses a payment that it already has.'),
    checkResult('new', 'New payments are still saved', findProblem(late.filter((delivery) => !delivery.repeated)), 'This includes equal amounts, cash, and equal numbers of two providers.'),
  ];
}

/** Checks the rows at the end. The script itself is never read. */
export function checkSolution(visible: Result & { ok: true }, second: SqlOutcome): CheckResult[] {
  return withSecondCheck(checkDeliveries(visible.deliveries), {
    title: 'The same script works for other payments',
    success: `${SECOND_DATA.before.length + SECOND_DATA.after.length} other messages led to the right rows.`,
    findProblem: () => {
      const result = readResult(SECOND_DATA, second);
      return result.ok ? firstFailure(checkDeliveries(result.deliveries), 'other payments') : result.error;
    },
  });
}
