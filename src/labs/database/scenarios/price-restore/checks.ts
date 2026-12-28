import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import { list } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import type { SqlOutcome } from '../../engine/run';
import { euros } from '../../report';
import { SECOND_DATA, type DataSet, type LogEntry, type Product } from './data';

/** One product before and after the script, with everything that the other tables know about it. */
export interface Case {
  before: Product;
  /** Null if the script removed the product. */
  after: Product | null;
  backup: Product | null;
  /** Price changes in the app, the oldest first. */
  log: LogEntry[];
  rightPrice: number;
}

export interface Restored {
  cases: Case[];
  /** Products that the shop had deleted before the script ran, but that exist now. */
  extra: Product[];
}

export type Result = ({ ok: true } & Restored) | { ok: false; error: string };

export const price = (cents: number) => euros(cents / 100);
export const clock = ({ changed_at }: LogEntry) => changed_at.slice(11);

export function readResult(data: DataSet, outcome: SqlOutcome): Result {
  if (!outcome.ok) return { ok: false, error: `SQLite: ${outcome.error}` };
  const table = outcome.after[0]!;
  if (!table.ok) return { ok: false, error: `This page cannot read the table products any more. SQLite: ${table.error}` };
  const products = (table.result?.rows ?? []).map(([id, name, cents, stock]) => ({ id, name, price: cents, stock }) as Product);
  return {
    ok: true,
    cases: data.products.map((before) => {
      const log = data.log.filter(({ product_id }) => product_id === before.id).sort((a, b) => a.changed_at.localeCompare(b.changed_at));
      const backup = data.backup.find(({ id }) => id === before.id) ?? null;
      return { before, after: products.find(({ id }) => id === before.id) ?? null, backup, log, rightPrice: log.at(-1)?.price ?? backup!.price };
    }),
    extra: products.filter(({ id }) => !data.products.some((candidate) => candidate.id === id)),
  };
}

const findWrongPrice = (reason: (found: Case) => string) => (found: Case) =>
  found.after && found.after.price !== found.rightPrice ? `${found.before.name} costs ${price(found.after.price)} now. ${reason(found)}` : null;

/** Compares the table with the backup, the log and its state before the script. The script itself is never read. */
export function checkRestored({ cases, extra }: Restored): CheckResult[] {
  const missing = cases.filter(({ after }) => !after).map(({ before }) => before.name);
  return [
    checkResult('backup', 'Prices without a change in the app are back', findFirst(cases.filter(({ log }) => log.length === 0), findWrongPrice(({ backup }) => `In the backup, it was ${price(backup!.price)}.`)), 'These products have the price from the backup.'),
    checkResult('log', 'Price changes in the app are kept', findFirst(cases.filter(({ log }) => log.length > 0), findWrongPrice(({ log }) => `In the app, the price was set to ${price(log.at(-1)!.price)} at ${clock(log.at(-1)!)}.`)), 'These products have the last price from the app.'),
    checkResult(
      'rest',
      'Names and stock stay as they are',
      findFirst(cases, ({ before, after }) => {
        if (!after) return null;
        if (after.stock !== before.stock) return `The shop had ${before.stock} of ${before.name} before the script, and ${after.stock} after it.`;
        return after.name === before.name ? null : `${before.name} is called ${after.name} again.`;
      }),
      'The sales of today are not lost.',
    ),
    checkResult(
      'products',
      'New products stay, and deleted ones do not come back',
      missing.length > 0 ? `${list(missing)} ${missing.length === 1 ? 'is' : 'are'} no longer in the shop.` : extra.length > 0 ? `${extra[0]!.name} was deleted today, but it is in the shop again.` : null,
      'The shop has the same products as before the script.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's script on both data sets. */
export function checkSolution(visible: Restored, second: SqlOutcome): CheckResult[] {
  return withSecondCheck(checkRestored(visible), {
    title: 'The same script works for another shop',
    success: 'The prices of another shop are right as well.',
    findProblem: () => {
      const result = readResult(SECOND_DATA, second);
      return result.ok ? firstFailure(checkRestored(result), 'other products') : result.error;
    },
  });
}
