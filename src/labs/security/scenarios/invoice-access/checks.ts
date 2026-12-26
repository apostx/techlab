import type { CheckResult } from '../../../../platform/types';
import type { ServerAnswer, ServerOutcome } from '../../engine/run';
import { mayOpen, SECOND_DATA, SECOND_REQUESTS, VISIBLE_DATA, VISIBLE_REQUESTS, type DataSet, type Invoice, type InvoiceRequest, type User } from './data';

/** One request with its answer, and what the data says about both. */
export interface Exchange {
  user: User | null;
  invoiceId: number;
  /** Null when there is no invoice with this number. */
  invoice: Invoice | null;
  /** Company that owns the invoice. */
  owner: string;
  answer: ServerAnswer;
}

export function readExchanges(data: DataSet, requests: InvoiceRequest[], answers: ServerAnswer[]): Exchange[] {
  return requests.map(({ userId, invoiceId }, i) => {
    const invoice = data.invoices.find((candidate) => candidate.id === invoiceId) ?? null;
    return {
      user: data.users.find((candidate) => candidate.id === userId) ?? null,
      invoiceId,
      invoice,
      owner: data.customers.find((customer) => customer.id === invoice?.customerId)?.name ?? '',
      answer: answers[i]!,
    };
  });
}

/** The body reveals what was rented or for how much, in any format. */
export const revealsInvoice = ({ invoice, answer }: Exchange) =>
  invoice !== null && answer.body !== null && [invoice.item, String(invoice.total)].some((secret) => answer.body!.includes(secret));

function isInvoice(body: string | null, invoice: Invoice): boolean {
  try {
    const value = JSON.parse(body ?? '');
    return (['id', 'item', 'total'] as const).every((column) => value?.[column] === invoice[column]);
  } catch {
    return false;
  }
}

/** Says what is wrong with an answer, or returns null. */
function findProblem(exchange: Exchange): string | null {
  const { user, invoiceId, invoice, owner, answer } = exchange;
  const { status, error } = answer;
  const who = user?.name ?? 'A visitor without a sign-in';
  const allowed = invoice !== null && mayOpen(user, invoice);

  if (!allowed && revealsInvoice(exchange)) {
    return status === 200
      ? `${who} received invoice ${invoiceId}, which belongs to ${owner}.`
      : `${who} got status ${status} for invoice ${invoiceId}, but the body still contains data of this invoice.`;
  }
  if (error) return `${who} asked for invoice ${invoiceId}, and the server reported an error: ${error}.`;
  if (status === null) return `${who} asked for invoice ${invoiceId} and never got an answer.`;

  if (allowed) {
    const reason = user!.role === 'finance' ? 'works in finance' : `works for ${owner}, which owns invoice ${invoiceId}`;
    if (status !== 200) return `${who} ${reason}, but got status ${status}${user!.role === 'finance' ? ` for invoice ${invoiceId}` : ''}.`;
    if (!isInvoice(answer.body, invoice)) return `${who} got status 200 for invoice ${invoiceId}, but the body is not the invoice with its id, item and total.`;
    return null;
  }
  if (status === 401 && user) return `${who} asked for invoice ${invoiceId} and got status 401. This status asks the user to sign in, but ${who} is already signed in.`;
  if (![401, 403, 404].includes(status)) return `${who} asked for invoice ${invoiceId} and got status ${status}. No invoice came back, but this status does not tell the browser that the request was refused.`;
  return null;
}

interface Criterion {
  id: string;
  title: string;
  success: string;
  covers: (exchange: Exchange) => boolean;
}

const CRITERIA: Criterion[] = [
  {
    id: 'own',
    title: 'Customers can open the invoices of their own company',
    success: 'This also works for an invoice that a colleague ordered.',
    covers: ({ user, invoice }) => user?.role === 'customer' && invoice?.customerId === user.customerId,
  },
  {
    id: 'foreign',
    title: 'Customers cannot open the invoices of other companies',
    success: 'The answer refuses the request and contains no data of the invoice.',
    covers: ({ user, invoice }) => user?.role === 'customer' && invoice !== null && invoice.customerId !== user.customerId,
  },
  {
    id: 'finance',
    title: 'Finance staff can open every invoice',
    success: 'The invoice came back complete.',
    covers: ({ user, invoice }) => user?.role === 'finance' && invoice !== null,
  },
  {
    id: 'others',
    title: 'Nobody else gets an invoice',
    success: 'Warehouse staff and visitors without a sign-in are refused.',
    covers: ({ user, invoice }) => user?.role !== 'customer' && user?.role !== 'finance' && invoice !== null,
  },
  {
    id: 'unknown',
    title: 'A number without an invoice is refused, without a server error',
    success: 'The browser learns that it gets no invoice.',
    covers: ({ invoice }) => invoice === null,
  },
];

const SECOND_TITLE = 'The same code works for other companies';

/** Compares the answers with the access rule. The code itself is never read. */
export function checkExchanges(exchanges: Exchange[]): CheckResult[] {
  return CRITERIA.map(({ id, title, success, covers }) => {
    const problems = exchanges.filter(covers).flatMap((exchange) => findProblem(exchange) ?? []);
    return { id, title, status: problems.length > 0 ? 'fail' : 'pass', detail: problems[0] ?? success };
  });
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: ServerAnswer[], second: ServerOutcome): CheckResult[] {
  const first = checkExchanges(readExchanges(VISIBLE_DATA, VISIBLE_REQUESTS, visible));
  if (first.some((check) => check.status !== 'pass')) {
    return [...first, { id: 'second', title: SECOND_TITLE, status: 'waiting', detail: 'Runs when the five checks above pass.' }];
  }
  const problem = secondProblem(second);
  return [...first, { id: 'second', title: SECOND_TITLE, status: problem ? 'fail' : 'pass', detail: problem ?? `All ${SECOND_REQUESTS.length} requests with other users and invoices got the right answer.` }];
}

function secondProblem(outcome: ServerOutcome): string | null {
  if (!outcome.ok) return outcome.error;
  const failed = checkExchanges(readExchanges(SECOND_DATA, SECOND_REQUESTS, outcome.answers)).find((check) => check.status === 'fail');
  return failed ? `With other companies, users and invoices, this check fails: ${failed.title}. ${failed.detail}` : null;
}
