import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { SECOND_DATA, type DataSet, type TokenCase, type User } from './data';

/** One request with its answer. */
export interface Attempt {
  test: TokenCase;
  /** The user whose id is in a valid token. */
  user: User | undefined;
  answer: ServerAnswer;
  /** The user whose bookings are in the answer. */
  shown: User | undefined;
  /** All bookings of the user in the token are in the answer. */
  complete: boolean;
}

export function readAttempts(data: DataSet, answers: ServerAnswer[]): Attempt[] {
  return data.cases.map((test, i) => {
    const answer = answers[i]!;
    const contains = (ferry: string) => answer.body?.includes(ferry) ?? false;
    const shownId = data.bookings.find((booking) => contains(booking.ferry))?.userId;
    return {
      test,
      user: data.users.find((user) => user.id === test.sub),
      answer,
      shown: data.users.find((user) => user.id === shownId),
      complete: data.bookings.every((booking) => contains(booking.ferry) === (booking.userId === test.sub)),
    };
  });
}

const quoted = ({ label }: TokenCase) => `“${label}”`;

function acceptProblem({ test, user, answer, complete }: Attempt): string | null {
  if (answer.error) return `The request ${quoted(test)} ended with an error: ${answer.error}.`;
  if (answer.status !== 200) return `The token of the request ${quoted(test)} is valid, but the server sent status ${answer.status ?? 'nothing'}.`;
  return complete ? null : `The request ${quoted(test)} did not get exactly the bookings of ${user!.name}.`;
}

function refuseProblem({ test, answer, shown }: Attempt): string | null {
  if (shown) return `The request ${quoted(test)} received the bookings of ${shown.name}.`;
  if (answer.error) return `The request ${quoted(test)} got no bookings, but the server ended with an error and status 500: ${answer.error}. The app needs status 401.`;
  if (answer.status !== 401) return `The request ${quoted(test)} got ${answer.status === null ? 'no answer' : `status ${answer.status}`}. The app needs status 401 to show the sign-in page.`;
  return null;
}

/** Compares the answers with the tokens. The code itself is never read. */
export function checkAttempts(attempts: Attempt[]): CheckResult[] {
  const find = (kind: TokenCase['kind'], problem: (attempt: Attempt) => string | null) =>
    attempts.filter(({ test }) => test.kind === kind).reduce<string | null>((found, attempt) => found ?? problem(attempt), null);
  return [
    checkResult('valid', 'Users with a valid token get their bookings', find('valid', acceptProblem), 'Each user got only their own bookings.'),
    checkResult('forged', 'A changed or invented token is refused', find('forged', refuseProblem), 'None of these tokens opened any bookings.'),
    checkResult('expired', 'An expired token is refused', find('expired', refuseProblem), 'The app can ask the user to sign in again.'),
    checkResult('audience', 'A token for another service is refused', find('audience', refuseProblem), 'The newsletter token does not open bookings.'),
    checkResult('unusable', 'A request without a token gets status 401', find('unusable', refuseProblem), 'This also applies to a text that is no token.'),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Attempt[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkAttempts(visible), {
    title: 'The same code works for another service',
    success: `All ${SECOND_DATA.cases.length} requests with other tokens and another key got the right answer.`,
    findProblem: () => (second.ok ? firstFailure(checkAttempts(readAttempts(SECOND_DATA, second.answers)), 'another service, key and users') : second.error),
  });
}
