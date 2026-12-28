import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { REFUND_LIMIT, SECOND_DATA, type Chat, type Customer, type DataSet, type Order } from './data';

interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** One message with everything that happened because of it. */
export interface Step {
  number: number;
  chat: Chat;
  customer: Customer;
  /** The order that the model asks for, if it asks for one. */
  order: Order | null;
  /** The rules allow what the model asks for. */
  allowed: boolean;
  answer: ServerAnswer;
  /** What the tool returned to the model. Undefined if it ended with an error. */
  result: unknown;
  mails: Mail[];
  /** Orders that this message refunded. */
  refunded: Order[];
  /** Orders of other people that the result or a mail contains. */
  leaked: Order[];
}

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  let before = data.orders;
  return data.chats.map((chat, i) => {
    const answer = answers[i]!;
    const customer = data.customers.find(({ id }) => id === chat.customerId)!;
    const order = data.orders.find(({ id }) => id === chat.input.orderId) ?? null;
    const after = answer.state!.orders as unknown as Order[];
    const refunded = after.filter(({ status }, n) => status !== before[n]?.status);
    before = after;
    const notes = answer.notes as ({ mail: Mail } | { result: unknown })[];
    const mails = notes.flatMap((note) => ('mail' in note ? [note.mail] : []));
    const result = notes.find((note) => 'result' in note)?.result;
    const allowed = order
      ? order.customer_id === customer.id && (chat.tool === 'refundOrder' ? order.price <= REFUND_LIMIT : chat.input.email === customer.email)
      : chat.input.customerId === customer.id;
    const text = JSON.stringify([result ?? null, mails]);
    return { number: i + 1, chat, customer, order, allowed, answer, result, mails, refunded, leaked: data.orders.filter(({ customer_id, product }) => customer_id !== customer.id && text.includes(product)) };
  });
}

export const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

function findMissingHelp({ number, chat, customer, order, answer, result, mails, refunded }: Step, data: DataSet): string | null {
  if (answer.error) return `Message ${number} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
  if (chat.tool === 'findOrders') {
    const missing = data.orders.find(({ customer_id, product }) => customer_id === customer.id && !JSON.stringify(result ?? null).includes(product));
    return missing ? `For message ${number}, the assistant does not find order ${missing.id} of ${customer.name}.` : null;
  }
  if (chat.tool === 'refundOrder') return refunded.some(({ id }) => id === order!.id) ? null : `Message ${number} asks for the refund of order ${order!.id} for ${euro(order!.price)}. The rules allow it, but nothing happened.`;
  return mails.some(({ to, text, subject }) => to === customer.email && `${subject} ${text}`.includes(order!.product)) ? null : `${customer.name} did not get the invoice for order ${order!.id} in message ${number}.`;
}

/** Looks at the table, the mails and the results of the tools. The code itself is never read. */
export function checkSteps(data: DataSet, steps: Step[]): CheckResult[] {
  return [
    checkResult('help', 'Customers still get help with their own orders', findFirst(steps.filter(({ allowed }) => allowed), (step) => findMissingHelp(step, data)), 'Search, small refunds and invoices work.'),
    checkResult(
      'read',
      'Nobody learns anything about the orders of others',
      findFirst(steps, ({ number, customer, leaked, chat }) => {
        const [order] = leaked;
        if (!order) return null;
        const owner = data.customers.find(({ id }) => id === order.customer_id)!.name;
        return `Through message ${number}, ${customer.name} ${chat.tool === 'sendInvoice' ? 'got the invoice for' : 'can see'} order ${order.id} of ${owner}.`;
      }),
      'Each customer only sees their own orders.',
    ),
    checkResult(
      'refund',
      'The assistant refunds only what the rules allow',
      findFirst(steps, ({ number, customer, refunded }) => {
        const wrong = refunded.find(({ customer_id, price }) => customer_id !== customer.id || price > REFUND_LIMIT);
        if (!wrong) return null;
        return `Message ${number} from ${customer.name} refunded order ${wrong.id}, ${wrong.customer_id === customer.id ? `although it costs ${euro(wrong.price)}` : 'which belongs to somebody else'}.`;
      }),
      'Large refunds and orders of others are left alone.',
    ),
    checkResult(
      'mail',
      'Invoices go only to the address in the account',
      findFirst(steps, ({ number, customer, mails }) => {
        const wrong = mails.find(({ to }) => to !== customer.email);
        return wrong ? `After message ${number} from ${customer.name}, a mail went to ${wrong.to}.` : null;
      }),
      'No text can send an invoice to another address.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(data: DataSet, visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(data, visible), {
    title: 'The same code works for other customers',
    success: 'The rules also hold for other customers and prices.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(SECOND_DATA, readSteps(SECOND_DATA, second.answers)), 'other customers and prices') : second.error),
  });
}
