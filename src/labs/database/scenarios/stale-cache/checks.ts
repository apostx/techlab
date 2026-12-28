import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { euros } from '../../report';
import { CACHE_MINUTES, SECOND_DATA, type Action, type DataSet, type Product } from './data';

/** One request with its answer, and what the server had to do for it. */
export interface Step {
  number: number;
  action: Action;
  answer: ServerAnswer;
  /** The table after the request. */
  products: Product[];
  /**
   * Where the answer has to come from. "cache" if the same page was loaded in the last ten minutes and did not change,
   * "database" if everything in the cache is too old, and null if both are fine.
   */
  source: 'cache' | 'database' | null;
}

export const price = (cents: number) => euros(cents / 100);
export const time = (minute: number) => `10:${String(minute).padStart(2, '0')}`;

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  // The minute in which each page was last stored, or in which it last changed.
  const loaded = new Map<number | undefined, { minute: number; changed: boolean }>();
  return data.actions.map((action, i) => {
    const { minute, product, newPrice } = action;
    const answer = answers[i]!;
    const products = answer.state!.products as unknown as Product[];
    let source: Step['source'] = null;
    if (newPrice !== undefined) {
      for (const page of [product, undefined]) loaded.set(page, { minute, changed: true });
    } else if (products.some(({ id }) => product === undefined || id === product)) {
      const last = loaded.get(product);
      const isOld = !last || minute - last.minute >= CACHE_MINUTES;
      source = isOld ? 'database' : last.changed ? null : 'cache';
      if (source !== 'cache') loaded.set(product, { minute, changed: false });
    }
    return { number: i + 1, action, answer, products, source };
  });
}

function parse(body: string | null): unknown {
  try {
    return JSON.parse(body ?? '');
  } catch {
    return null;
  }
}

/** The price that a visitor sees for a product, on its page or in the list. */
export function seenPrice({ action, answer }: Step, id: number): number | undefined {
  const body = parse(answer.body) as Product | Product[] | null;
  const product = action.product === undefined ? (Array.isArray(body) ? body.find((candidate) => candidate?.id === id) : undefined) : (body as Product | null);
  return product?.id === id ? product.price : undefined;
}

function findOldPrice(step: Step): string | null {
  const { number, action, answer, products } = step;
  const page = action.product === undefined ? 'the list' : `the page of product ${action.product}`;
  if (answer.error) return `Request ${number} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
  const shown = products.filter(({ id }) => action.product === undefined || id === action.product);
  if (shown.length === 0) return answer.status === 404 ? null : `Request ${number} asks for a product that does not exist, but got status ${answer.status ?? 'nothing'}.`;
  for (const product of shown) {
    const seen = seenPrice(step, product.id);
    if (seen === undefined) return `At ${time(action.minute)}, ${page} does not show ${product.name}.`;
    if (seen !== product.price) return `At ${time(action.minute)}, ${page} shows ${price(seen)} for ${product.name}. The price is ${price(product.price)}.`;
  }
  return null;
}

/** Compares each answer with the table at this moment. The code itself is never read. */
export function checkSteps(data: DataSet, steps: Step[]): CheckResult[] {
  const reads = steps.filter(({ action }) => action.newPrice === undefined);
  const changes = steps.filter(({ action }) => action.newPrice !== undefined);
  return [
    checkResult(
      'change',
      'The office can change a price',
      findFirst(changes, ({ number, action, answer, products }) => {
        if (answer.error) return `Request ${number} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
        const known = data.products.some(({ id }) => id === action.product);
        const ok = answer.status !== null && answer.status < 300;
        if (!known) return ok ? `Request ${number} changes a product that does not exist, but the server confirmed it.` : null;
        if (!ok) return `The server answered request ${number} with ${answer.status === null ? 'nothing' : `status ${answer.status}`}.`;
        return products.find(({ id }) => id === action.product)?.price === action.newPrice ? null : `After request ${number}, the database does not have the new price.`;
      }),
      'The database has the new price after each change.',
    ),
    checkResult('product', 'A product page shows the new price at once', findFirst(reads.filter(({ action }) => action.product !== undefined), findOldPrice), 'All product pages have the price from the database.'),
    checkResult('list', 'The list shows the new price at once', findFirst(reads.filter(({ action }) => action.product === undefined), findOldPrice), 'The list has the prices from the database.'),
    checkResult(
      'cached',
      'Pages without a change still come from the cache',
      findFirst(reads, ({ number, action, answer, source }) => (source === 'cache' && answer.sql.length > 0 ? `Request ${number} at ${time(action.minute)} went to the database, although nothing on this page had changed.` : null)),
      'The database only works for new or changed pages.',
    ),
    checkResult(
      'expiry',
      'Nothing stays in the cache for more than ten minutes',
      findFirst(reads, ({ number, action, answer, source }) => (source === 'database' && answer.sql.length === 0 ? `Request ${number} at ${time(action.minute)} got an entry that is older than ten minutes.` : null)),
      'Old entries are loaded again.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], data: DataSet, second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(data, visible), {
    title: 'The same code works for other products',
    success: 'Other products and several changes in a row are right as well.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(SECOND_DATA, readSteps(SECOND_DATA, second.answers)), 'other products and changes') : second.error),
  });
}
