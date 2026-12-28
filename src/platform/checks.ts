import type { CheckResult } from './types';

/** A finished check. It passes when no problem was found. */
export const checkResult = (id: string, title: string, problem: string | null, success: string): CheckResult => ({
  id,
  title,
  status: problem ? 'fail' : 'pass',
  detail: problem ?? success,
});

/** The first problem in a list of steps or requests, or null. */
export function findFirst<Item>(items: Item[], findProblem: (item: Item) => string | null): string | null {
  for (const item of items) {
    const problem = findProblem(item);
    if (problem) return problem;
  }
  return null;
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

interface SecondCheck {
  title: string;
  success: string;
  /** Runs only when all other checks pass. Returns null if there is no problem. */
  findProblem: () => string | null;
}

/** Adds the check with a second data set. It is the last one, because its feedback is about data that nobody sees. */
export function withSecondCheck(first: CheckResult[], { title, success, findProblem }: SecondCheck): CheckResult[] {
  if (first.some((check) => check.status !== 'pass')) {
    return [...first, { id: 'second', title, status: 'waiting', detail: `Runs when the ${NUMBERS[first.length]} checks above pass.` }];
  }
  return [...first, checkResult('second', title, findProblem(), success)];
}

/** Says which check fails with the second data set, or returns null. */
export function firstFailure(checks: CheckResult[], change: string): string | null {
  const failed = checks.find((check) => check.status === 'fail');
  return failed ? `With ${change}, this check fails: ${failed.title}. ${failed.detail}` : null;
}
