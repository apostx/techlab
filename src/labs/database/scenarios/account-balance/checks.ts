import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { euros } from '../../report';
import { SECOND_DATA, type Account, type DataSet, type Transfer } from './data';

/** One request with its answer, and what it changed in the database. */
export interface Step {
  number: number;
  transfer: Transfer;
  answer: ServerAnswer;
  before: Account[];
  after: Account[];
  /** Number of new rows in the history. */
  entries: number;
  /** The rules of the bank allow this transfer. */
  allowed: boolean;
  /** Money moved from one account to the other, and the history shows it. */
  complete: boolean;
  /** Nothing in the database is different. */
  unchanged: boolean;
}

export const inEuros = (amount: number) => euros(amount / 100);
export const total = (accounts: Account[]) => accounts.reduce((sum, account) => sum + account.balance, 0);

const isAllowed = (accounts: Account[], { sender, receiver, amount }: Transfer) => {
  const from = accounts.find((account) => account.id === sender);
  const to = accounts.find((account) => account.id === receiver);
  return from !== undefined && to !== undefined && amount > 0 && from.balance >= amount && (to.maximum === null || to.balance + amount <= to.maximum);
};

const move = (accounts: Account[], { sender, receiver, amount }: Transfer) =>
  accounts.map((account) => ({ ...account, balance: account.balance + (account.id === receiver ? amount : 0) - (account.id === sender ? amount : 0) }));

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Each step starts with the data that the step before it left behind. */
export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  let before = data.accounts;
  let history: unknown[] = [];
  return data.transfers.map((transfer, i) => {
    const answer = answers[i]!;
    const after = answer.state!.accounts as unknown as Account[];
    const nextHistory = answer.state!.transfers!;
    const { sender, receiver, amount } = transfer;
    const step: Step = {
      number: i + 1,
      transfer,
      answer,
      before,
      after,
      entries: nextHistory.length - history.length,
      allowed: isAllowed(before, transfer),
      complete: isEqual(after, move(before, transfer)) && isEqual(nextHistory, [...history, { sender, receiver, amount }]),
      unchanged: isEqual(after, before) && isEqual(nextHistory, history),
    };
    before = after;
    history = nextHistory;
    return step;
  });
}

/** Says which part of a transfer happened and which did not. */
export function describeDamage({ before, after, entries }: Step): string {
  const difference = total(after) - total(before);
  if (difference !== 0) return `${inEuros(Math.abs(difference))} ${difference < 0 ? 'disappeared' : 'came out of nowhere'}`;
  if (isEqual(before, after)) return `the history has ${entries > 0 ? 'an entry for it' : 'lost an entry'}`;
  return entries === 0 ? 'money moved, but the history does not show it' : 'the wrong amount moved';
}

const succeeded = ({ answer }: Step) => answer.status !== null && answer.status < 400;

function findValidProblem(step: Step): string | null {
  const { number, answer, complete, unchanged } = step;
  if (complete && succeeded(step)) return null;
  if (complete) return `Transfer ${number} moved the money, but the server answered with ${answer.status === null ? 'nothing' : `status ${answer.status}`}.`;
  const reason = answer.error ? ` The server reported: ${answer.error.replace(/^Error: /, '')}.` : '';
  return `Transfer ${number} is valid, but ${unchanged ? 'no money moved' : describeDamage(step)}.${reason}`;
}

const first = (steps: Step[], problem: (step: Step) => string | null) => steps.reduce<string | null>((found, step) => found ?? problem(step), null);

/** Compares the database before and after each request. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  const cut = steps.filter((step) => step.transfer.powerCut);
  const others = steps.filter((step) => !step.answer.powerCut);
  const refused = others.filter((step) => !step.allowed);
  return [
    checkResult('valid', 'A valid transfer moves the money', first(others.filter((step) => step.allowed), findValidProblem), 'Both balances and the history are right after each valid transfer.'),
    checkResult(
      'refused',
      'A transfer that fails changes nothing',
      first(refused, (step) => (step.unchanged ? null : `Transfer ${step.number} failed, but ${describeDamage(step)}.`)),
      'After each failed transfer, the database is the same as before.',
    ),
    checkResult(
      'status',
      'The app learns that a transfer failed',
      first(refused, (step) => (step.answer.status === null ? `Transfer ${step.number} never got an answer.` : succeeded(step) ? `The server answered transfer ${step.number} with status ${step.answer.status}, as if it had worked.` : null)),
      'Each failed transfer got an error status.',
    ),
    checkResult(
      'power',
      'A power cut does not leave half a transfer',
      first(cut, (step) => {
        if (!step.answer.powerCut) return `The server changed nothing during transfer ${step.number}, so the power cut could not be tested.`;
        if (!step.unchanged && !step.complete) return `The server lost its power during transfer ${step.number}. After the restart, ${describeDamage(step)}.`;
        return step.unchanged && succeeded(step) ? `The server confirmed transfer ${step.number} before it was saved. The power cut then removed it.` : null;
      }),
      'After the restart, the database has the whole transfer or no part of it.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works for other accounts',
    success: `${SECOND_DATA.transfers.length} other transfers and failures left the right balances.`,
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'other accounts and transfers') : second.error),
  });
}
