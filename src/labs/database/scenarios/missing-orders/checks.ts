import type { CheckResult } from '../../../../platform/types';
import type { QueryResult, SqlOutcome, SqlValue } from '../../engine/run';
import { inWeek, SECOND_DATA, VISIBLE_DATA, type DataSet } from './data';

export interface ReportRow {
  id: number;
  customer: string | null;
  total: number | null;
}

export type Report = { ok: true; rows: ReportRow[] } | { ok: false; problem: string };

const REPORT_COLUMNS = ['id', 'customer', 'total'] as const;

export const euros = (amount: number) => `€${amount.toFixed(2)}`;
const cents = (amount: number) => Math.round(amount * 100);
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Lists a few ids and counts the rest, so feedback stays short for any result size. */
function listIds(ids: number[]): string {
  const shown = ids.slice(0, 5).join(', ');
  return ids.length > 5 ? `${shown} and ${ids.length - 5} more` : shown;
}

const asNumber = (value: SqlValue | undefined) => (value === null || value === undefined || value === '' ? null : Number(value));
const asText = (value: SqlValue | undefined) => (value === null || value === undefined ? null : String(value));

/** Reads a query result as a weekly report, or says why it is not one. */
export function readReport(result: QueryResult | null): Report {
  if (!result) return { ok: false, problem: 'The query returned no result table.' };
  const position = (name: string) => result.columns.findIndex((column) => column.toLowerCase() === name);
  const missing = REPORT_COLUMNS.filter((name) => position(name) < 0);
  if (missing.length > 0) {
    return { ok: false, problem: `The report needs the columns id, customer and total. Not in your result: ${missing.join(', ')}.` };
  }
  if (result.truncated) return { ok: false, problem: `The query returned more than ${result.rows.length} rows, so the checks did not run.` };
  const [id, customer, total] = REPORT_COLUMNS.map(position) as [number, number, number];
  return {
    ok: true,
    rows: result.rows.map((row) => ({ id: Number(row[id]), customer: asText(row[customer]), total: asNumber(row[total]) })),
  };
}

const TITLES = {
  complete: 'Every order from 2–8 November appears once',
  week: 'No order from another week',
  names: 'Every row has the right customer name',
  total: 'The total matches the payment provider',
  second: 'The same query works on a second data set',
} as const;

const result = (id: keyof typeof TITLES, problem: string | null, success: string): CheckResult => ({
  id,
  title: TITLES[id],
  status: problem ? 'fail' : 'pass',
  detail: problem ?? success,
});

/** Compares a report with the data it was built from. No particular query is expected. */
export function checkReport(data: DataSet, rows: ReportRow[]): CheckResult[] {
  const expected = data.orders.filter(inWeek);
  const orders = new Map(data.orders.map((order) => [order.id, order]));
  const names = new Map(data.customers.map((customer) => [customer.id, customer.name]));
  const none = rows.length === 0 ? 'The query returned no rows.' : null;

  const returned = new Map<number, number>();
  for (const row of rows) returned.set(row.id, (returned.get(row.id) ?? 0) + 1);

  const absent = expected.filter((order) => !returned.has(order.id)).map((order) => order.id);
  const repeated = expected.filter((order) => (returned.get(order.id) ?? 0) > 1).map((order) => order.id);
  const complete = absent.length > 0
    ? `${expected.length - absent.length} of ${expected.length} orders returned. Not in the result: ${listIds(absent)}.`
    : repeated.length > 0
      ? `These orders appear more than once: ${listIds(repeated)}.`
      : null;

  const outside = [...returned.keys()].filter((id) => !expected.some((order) => order.id === id));

  const unnamed = rows.filter((row) => !row.customer?.trim()).map((row) => row.id);
  const misnamed = rows.find((row) => {
    const order = orders.get(row.id);
    if (!order || !row.customer?.trim()) return false;
    // Any label is fine for an order without a customer, but not the name of a real one.
    return order.customerId === null ? [...names.values()].includes(row.customer) : names.get(order.customerId) !== row.customer;
  });
  const naming = unnamed.length > 0
    ? `${plural(unnamed.length, 'row has', 'rows have')} no customer name: ${listIds(unnamed)}. Finance uses the word Guest when there is no name.`
    : misnamed
      ? `Order ${misnamed.id} shows ${misnamed.customer}, but the order does not belong to this customer.`
      : null;

  const goal = expected.reduce((sum, order) => sum + order.total, 0);
  const actual = rows.reduce((sum, row) => sum + (row.total ?? 0), 0);
  const changed = rows.find((row) => orders.has(row.id) && cents(row.total ?? NaN) !== cents(orders.get(row.id)!.total));
  const amounts = cents(actual) !== cents(goal)
    ? `Your report: ${euros(actual)}. Payment provider: ${euros(goal)}.`
    : changed
      ? `Order ${changed.id} shows ${changed.total === null ? 'no total' : euros(changed.total)}, but the orders table has ${euros(orders.get(changed.id)!.total)}.`
      : null;

  return [
    result('complete', complete, `All ${expected.length} orders are in the report.`),
    result('week', none ?? (outside.length > 0 ? `Not from this week: ${listIds(outside)}.` : null), 'The report has no other orders.'),
    result('names', none ?? naming, 'No row has an empty or wrong name.'),
    result('total', none ?? amounts, `Both show ${euros(goal)}.`),
  ];
}

/** All acceptance checks for one run of the learner's query on both data sets. */
export function checkSolution(visible: QueryResult | null, second: SqlOutcome): CheckResult[] {
  const report = readReport(visible);
  const first = report.ok
    ? checkReport(VISIBLE_DATA, report.rows)
    : (['complete', 'week', 'names', 'total'] as const).map((id) => result(id, report.problem, ''));
  if (first.some((check) => check.status !== 'pass')) {
    return [...first, { id: 'second', title: TITLES.second, status: 'waiting', detail: 'Runs when the four checks above pass.' }];
  }
  return [...first, result('second', secondProblem(second), 'The report is also correct for eight other orders.')];
}

function secondProblem(outcome: SqlOutcome): string | null {
  if (!outcome.ok) return `The query stopped with an error: ${outcome.error}`;
  const report = readReport(outcome.result);
  if (!report.ok) return report.problem;
  const failed = checkReport(SECOND_DATA, report.rows).find((check) => check.status === 'fail');
  return failed ? `With other orders and customers, this check fails: ${failed.title}. ${failed.detail}` : null;
}
