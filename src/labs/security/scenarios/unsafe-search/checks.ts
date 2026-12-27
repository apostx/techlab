import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { matches, SECOND_DATA, type Customer, type DataSet, type Product } from './data';

/** One search with its answer, and what the answer contains. */
export interface Search {
  text: string;
  answer: ServerAnswer;
  /** Products that the visitor should get. */
  expected: Product[];
  /** Published products in the answer. */
  products: Product[];
  unpublished: Product[];
  customers: Customer[];
}

export function readSearches(data: DataSet, answers: ServerAnswer[]): Search[] {
  return data.searches.map((text, i) => {
    const answer = answers[i]!;
    // Searches the raw text, so that data in an error message counts as well.
    const contains = (value: string) => answer.body?.includes(JSON.stringify(value).slice(1, -1)) ?? false;
    const products = data.products.filter((product) => contains(product.name));
    return {
      text,
      answer,
      expected: matches(data, text),
      products: products.filter((product) => product.published === 1),
      unpublished: products.filter((product) => product.published === 0),
      customers: data.customers.filter((customer) => contains(customer.name) || contains(customer.email)),
    };
  });
}

const quoted = (text: string) => (text ? `The search for “${text}”` : 'A search with an empty text');
const names = (products: Product[]) => products.map((product) => product.name).join('; ');

function isList(body: string | null, expected: Product[]): boolean {
  try {
    const rows: unknown = JSON.parse(body ?? '');
    return Array.isArray(rows) && expected.every(({ id, name, price }) => rows.some((row) => row?.id === id && row.name === name && row.price === price));
  } catch {
    return false;
  }
}

/** A search must return exactly the products that match. */
function findProblem({ text, answer, expected, products }: Search): string | null {
  const { status, error } = answer;
  if (error) return `${quoted(text)} ended with an error: ${error.replace(/^Error: /, '')}.`;
  if (status === null) return `${quoted(text)} never got an answer.`;
  // Without a match, a refusal is as good as an empty list.
  if (expected.length === 0 && status >= 400 && status < 500) return null;
  if (status !== 200) return `${quoted(text)} got status ${status}.`;
  const absent = expected.filter((product) => !products.includes(product));
  if (absent.length > 0) return `${quoted(text)} does not find: ${names(absent)}.`;
  const extra = products.filter((product) => !expected.includes(product));
  if (extra.length > 0) return `${quoted(text)} returned ${extra.length === 1 ? 'a product' : `${extra.length} products`} without this text in the name, such as ${extra[0]!.name}.`;
  return isList(answer.body, expected) ? null : `${quoted(text)} got an answer that is not a list of products with id, name and price.`;
}

/** Search texts that no product name contains and that end the quoted text of a statement. */
const isTrick = ({ text, expected }: Search) => text.includes("'") && expected.length === 0;

const first = (searches: Search[], problem: (search: Search) => string | null) => searches.reduce<string | null>((found, search) => found ?? problem(search), null);

/** Compares the answers with the data. The code itself is never read. */
export function checkSearches(searches: Search[]): CheckResult[] {
  const normal = searches.filter((search) => !isTrick(search));
  return [
    checkResult('normal', 'A search finds the right products', first(normal.filter(({ text }) => !text.includes("'")), findProblem), 'Each search returned the published products with this text in the name.'),
    checkResult('apostrophe', 'The search text can contain an apostrophe', first(normal.filter(({ text }) => text.includes("'")), findProblem), 'The shop finds products with an apostrophe in the name.'),
    checkResult(
      'unpublished',
      'No search shows an unpublished product',
      first(searches, ({ text, unpublished }) => (unpublished.length > 0 ? `${quoted(text)} shows a product that is not published: ${unpublished[0]!.name}.` : null)),
      'Unpublished products are in no answer.',
    ),
    checkResult(
      'customers',
      'No search shows data of customers',
      first(searches, ({ text, customers }) => (customers.length > 0 ? `${quoted(text)} shows the name or the email of ${customers[0]!.name}.` : null)),
      'Names and emails of customers are in no answer.',
    ),
    checkResult('tricks', 'SQL in the search box is only a text to search for', first(searches.filter(isTrick), findProblem), 'No product has such a name, so the answer has no products.'),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Search[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSearches(visible), {
    title: 'The same code works for other products and searches',
    success: `All ${SECOND_DATA.searches.length} other searches got the right answer.`,
    findProblem: () => (second.ok ? firstFailure(checkSearches(readSearches(SECOND_DATA, second.answers)), 'other products and searches') : second.error),
  });
}
