import type { CheckResult } from '../../../../platform/types';
import type { QueryResult, SqlOutcome } from '../../engine/run';
import { asNumber, asText, cents, euros, plural, readColumns } from '../../report';
import { SECOND_DATA, VISIBLE_DATA, type DataSet, type Order } from './data';

export interface ReportRow {
  country: string | null;
  orders: number | null;
  items: number | null;
  revenue: number | null;
}

export type Report = { ok: true; rows: ReportRow[] } | { ok: false; problem: string };

type Measure = 'orders' | 'items' | 'revenue';

export function readReport(result: QueryResult | null): Report {
  const table = readColumns(result, ['country', 'orders', 'items', 'revenue']);
  if (!table.ok) return table;
  return {
    ok: true,
    rows: table.rows.map((row) => ({ country: asText(row.country), orders: asNumber(row.orders), items: asNumber(row.items), revenue: asNumber(row.revenue) })),
  };
}

/** The number that a report shows for a country, in all its rows together. */
const shown = (rows: ReportRow[], country: string, measure: Measure) =>
  rows.filter((row) => row.country === country).reduce((sum, row) => sum + (row[measure] ?? NaN), 0);

/** What one order adds to a report: the difference to the same report without this order. */
export interface Addition {
  orders: number;
  revenue: number;
}

export function measureAddition(order: Order, all: Report, without: Report): Addition | null {
  if (!all.ok || !without.ok) return null;
  const difference = (measure: Measure) => shown(all.rows, order.country, measure) - shown(without.rows, order.country, measure);
  const addition = { orders: difference('orders'), revenue: cents(difference('revenue')) / 100 };
  return Number.isNaN(addition.orders + addition.revenue) ? null : addition;
}

const TITLES = {
  rows: 'The report has one row for each country',
  items: 'The number of items is right',
  orders: 'The number of orders is right',
  revenue: 'The revenue matches the payment provider',
  second: 'The same query works on a second data set',
} as const;

const result = (id: keyof typeof TITLES, problem: string | null, success: string): CheckResult => ({
  id,
  title: TITLES[id],
  status: problem ? 'fail' : 'pass',
  detail: problem ?? success,
});

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Compares a report with the data it was built from. No particular query is expected. */
export function checkReport(data: DataSet, rows: ReportRow[]): CheckResult[] {
  const countries = [...new Set(data.orders.map((order) => order.country))].sort();
  const expected = (country: string, measure: Measure) => {
    const orders = data.orders.filter((order) => order.country === country);
    if (measure === 'orders') return orders.length;
    if (measure === 'revenue') return orders.reduce((sum, order) => sum + order.total, 0);
    return data.items.filter((item) => orders.some((order) => order.id === item.orderId)).reduce((sum, item) => sum + item.quantity, 0);
  };
  const total = (measure: Measure) => countries.reduce((sum, country) => sum + expected(country, measure), 0);

  const count = (country: string) => rows.filter((row) => row.country === country).length;
  const absent = countries.filter((country) => count(country) === 0);
  const repeated = countries.filter((country) => count(country) > 1);
  const unknown = rows.find((row) => row.country === null || !countries.includes(row.country));
  const rowProblem =
    rows.length === 0 ? 'The query returned no rows.'
    : absent.length > 0 ? `Not in the report: ${list(absent)}.`
    : repeated.length > 0 ? `${repeated[0]} appears in ${count(repeated[0]!)} rows.`
    : unknown ? `One row shows ${unknown.country ?? 'NULL'} as the country, but no order has this value.`
    : null;

  const describe: Record<Measure, (country: string, value: string, goal: number) => string> = {
    orders: (country, value, goal) => `The report shows ${value} for ${country}. The orders table has ${goal}.`,
    items: (country, value, goal) => `The report shows ${value} for ${country}. Its orders contain ${goal}.`,
    revenue: (country, value, goal) => `The report shows ${value} for ${country}. The payment provider received ${euros(goal)}.`,
  };
  const format = (measure: Measure, value: number) =>
    Number.isNaN(value) ? 'no number' : measure === 'revenue' ? euros(value) : plural(value, measure.slice(0, -1));

  function findProblem(measure: Measure): string | null {
    const wrong = countries.filter((country) => count(country) === 0 || cents(shown(rows, country, measure)) !== cents(expected(country, measure)));
    if (wrong.length === 0) return null;
    // The largest difference is the easiest one to trace.
    const gap = (country: string) => Math.abs(shown(rows, country, measure) - expected(country, measure)) || 0;
    const [worst, ...others] = wrong.sort((a, b) => gap(b) - gap(a));
    if (count(worst!) === 0) return `The report shows nothing for ${worst}.`;
    const first = describe[measure](worst!, format(measure, shown(rows, worst!, measure)), expected(worst!, measure));
    return others.length > 0 ? `${first} Also wrong: ${list(others)}.` : first;
  }

  return [
    result('rows', rowProblem, `${list(countries)} have one row each.`),
    result('items', findProblem('items'), `The orders contain ${total('items')} items.`),
    result('orders', findProblem('orders'), `All ${total('orders')} orders are counted once.`),
    result('revenue', findProblem('revenue'), `Both show ${euros(total('revenue'))}.`),
  ];
}

/** All acceptance checks for one run of the learner's query on both data sets. */
export function checkSolution(report: Report, second: SqlOutcome): CheckResult[] {
  const first = report.ok
    ? checkReport(VISIBLE_DATA, report.rows)
    : (['rows', 'items', 'orders', 'revenue'] as const).map((id) => result(id, report.problem, ''));
  if (first.some((check) => check.status !== 'pass')) {
    return [...first, { id: 'second', title: TITLES.second, status: 'waiting', detail: 'Runs when the four checks above pass.' }];
  }
  return [...first, result('second', secondProblem(second), `The report is also correct for ${SECOND_DATA.orders.length} other orders.`)];
}

function secondProblem(outcome: SqlOutcome): string | null {
  if (!outcome.ok) return `The query stopped with an error: ${outcome.error}`;
  const report = readReport(outcome.result);
  if (!report.ok) return report.problem;
  const failed = checkReport(SECOND_DATA, report.rows).find((check) => check.status === 'fail');
  return failed ? `With other orders and countries, this check fails: ${failed.title}. ${failed.detail}` : null;
}
