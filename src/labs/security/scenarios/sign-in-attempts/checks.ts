import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { LOCK_MINUTES, MAX_ATTEMPTS, SECOND_DATA, type Attempt, type DataSet } from './data';

type UserState = { failed_attempts: number; locked_until: number | null };

/** One attempt with its answer, and what the rules say about it. */
export interface Step {
  number: number;
  attempt: Attempt;
  answer: ServerAnswer;
  /** The name of the account, or null if there is none. */
  name: string | null;
  isRight: boolean;
  /** Wrong passwords in a row for this account, before this attempt. */
  failed: number;
  /** The end of the lock in minutes, if the account is locked at this moment. */
  lockedUntil: number | null;
  /** The columns of the account after the attempt. */
  state: UserState | null;
}

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  const accounts = new Map<string, { failed: number; lockedUntil: number }>();
  return data.attempts.map((attempt, i) => {
    const user = data.users.find(({ email }) => email === attempt.email);
    const isRight = user?.password === attempt.password;
    const account = accounts.get(attempt.email) ?? { failed: 0, lockedUntil: 0 };
    const isLocked = attempt.minute < account.lockedUntil;
    const step = { number: i + 1, attempt, answer: answers[i]!, name: user?.name ?? null, isRight, failed: account.failed, lockedUntil: isLocked ? account.lockedUntil : null };
    if (!isLocked) {
      const failed = isRight ? 0 : account.failed + 1;
      const isLast = failed === MAX_ATTEMPTS;
      accounts.set(attempt.email, { failed: isLast ? 0 : failed, lockedUntil: isLast ? attempt.minute + LOCK_MINUTES : 0 });
    }
    return { ...step, state: (answers[i]!.state!.users!.find(({ id }) => id === user?.id) as unknown as UserState) ?? null };
  });
}

export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const describe = ({ number, attempt }: Step) => `attempt ${number} at ${clock(attempt.minute)}`;
const describeStatus = ({ status, error }: ServerAnswer) => (status === null ? 'no answer' : `status ${status}${error ? ` (${error.replace(/^Error: /, '')})` : ''}`);

/** Compares each answer with the rules. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  const locked = steps.filter(({ lockedUntil }) => lockedUntil !== null);
  const open = steps.filter(({ lockedUntil }) => lockedUntil === null);
  const right = open.filter(({ isRight }) => isRight);
  // Right after a lock, the same account must work again.
  const isAfterLock = (step: Step) => locked.some(({ number, attempt }) => number < step.number && attempt.email === step.attempt.email);

  const findRefused = (step: Step) => (step.answer.status === 200 ? null : `${step.name} used the right password in ${describe(step)}, but got ${describeStatus(step.answer)}.`);
  return [
    checkResult('right', 'The right password opens the account', findFirst(right.filter((step) => !isAfterLock(step)), findRefused), 'People can sign in, also after one or two mistakes.'),
    checkResult(
      'wrong',
      'A wrong password gets status 401',
      findFirst(open.filter(({ isRight }) => !isRight), (step) => {
        // The attempt that reaches the limit can already say so. For an unknown account, both are fine.
        const canBeLast = step.failed === MAX_ATTEMPTS - 1 || step.name === null;
        return step.answer.status === 401 || (canBeLast && step.answer.status === 429) ? null : `The password in ${describe(step)} is wrong. The answer was ${describeStatus(step.answer)}.`;
      }),
      'The answers do not say if the email or the password was wrong.',
    ),
    checkResult(
      'locked',
      `After ${MAX_ATTEMPTS} wrong passwords, the account is locked`,
      findFirst(locked, (step) => {
        if (step.answer.status === 429) return null;
        const reason = `There were ${MAX_ATTEMPTS} wrong passwords for ${step.name} just before.`;
        return step.answer.status === 200 ? `${describe(step).replace('a', 'A')} opened the account. ${reason}` : `${describe(step).replace('a', 'A')} must get status 429, but it got ${describeStatus(step.answer)}. ${reason}`;
      }),
      'During this time, even the right password gets status 429.',
    ),
    checkResult('again', `After ${LOCK_MINUTES} minutes, the account works again`, findFirst(right.filter(isAfterLock), findRefused), 'The owner of the account can sign in.'),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works for other accounts',
    success: 'Several attacks at the same time are handled as well.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'other accounts and times') : second.error),
  });
}
