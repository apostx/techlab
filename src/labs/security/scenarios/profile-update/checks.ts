import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import { list } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import { OWN_FIELDS, SECOND_DATA, type DataSet, type Update, type User } from './data';

/** One request with the users before and after it. */
export interface Step {
  number: number;
  update: Update;
  /** The request has only fields that people may change. */
  allowed: boolean;
  answer: ServerAnswer;
  user: User;
  /** Columns that changed, with the name of the person if it is somebody else. */
  changed: { column: keyof User; who: User; before: string | number; after: string | number }[];
}

const COLUMNS = ['id', 'name', 'phone', 'city', 'role', 'credit', 'company_id'] as const;
export const isOwnField = (field: string) => (OWN_FIELDS as readonly string[]).includes(field);

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  let before = data.users;
  return data.updates.map((update, i) => {
    const answer = answers[i]!;
    const after = answer.state!.users as unknown as User[];
    // Users are compared by position, because the id itself can change. SQLite moves such a row, so the rest is sorted out by name.
    const find = (user: User) => after.find(({ id }) => id === user.id) ?? after.find((other) => !before.some(({ id }) => id === other.id)) ?? user;
    const changed = before.flatMap((user) => {
      const now = find(user);
      return COLUMNS.filter((column) => now[column] !== user[column]).map((column) => ({ column, who: user, before: user[column], after: now[column] }));
    });
    const user = before.find(({ id }) => id === update.userId) ?? data.users.find(({ id }) => id === update.userId)!;
    before = after;
    return { number: i + 1, update, allowed: Object.keys(update.body).every(isOwnField), answer, user, changed };
  });
}

const firstName = ({ name }: User) => name.split(' ')[0]!;
const isSuccess = (status: number | null) => status !== null && status >= 200 && status < 300;

function findLostChange({ number, update, answer, user, changed }: Step): string | null {
  if (!isSuccess(answer.status)) return `Request ${number} from ${firstName(user)} has only allowed fields, but got status ${answer.status ?? 'nothing'}.`;
  const lost = Object.entries(update.body).filter(([field, value]) => changed.find(({ column, who }) => column === field && who === user)?.after !== value);
  if (lost.length > 0) return `Request ${number} did not change the ${list(lost.map(([field]) => field))} of ${firstName(user)}.`;
  const other = changed.find(({ column, who }) => who !== user || !(column in update.body));
  return other ? `Request ${number} also changed the ${other.column} of ${firstName(other.who)}.` : null;
}

const findForbidden = (steps: Step[], columns: (keyof User)[]) =>
  findFirst(steps, ({ number, changed, user }) => {
    const found = changed.find(({ column }) => columns.includes(column));
    if (!found) return null;
    const name = { role: 'role', credit: 'credit', company_id: 'company', id: 'id' }[found.column as string];
    return `Request ${number} changed the ${name} of ${firstName(found.who)} from ${found.before} to ${found.after}.${found.who === user ? '' : ` It came from ${firstName(user)}.`}`;
  });

/** Compares the table before and after each request. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  return [
    checkResult('own', 'People can change their own profile', findFirst(steps.filter(({ allowed }) => allowed), findLostChange), 'Name, phone and city are saved, also if only one of them is sent.'),
    checkResult('rights', 'Nobody can give themselves rights or credit', findForbidden(steps, ['role', 'credit']), 'Role and credit are the same after all requests.'),
    checkResult('company', 'Nobody can move to another company or account', findForbidden(steps, ['company_id', 'id']), 'Company and id are the same after all requests.'),
    checkResult(
      'answers',
      'Requests with other fields get a clear answer',
      findFirst(steps.filter(({ allowed }) => !allowed), ({ number, answer }) => (answer.status === null ? `Request ${number} never got an answer.` : answer.status >= 500 ? `Request ${number} ended with status ${answer.status}. ${answer.error ?? ''}`.trim() : null)),
      'None of them ends with an error of the server.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works for other people and fields',
    success: 'Other forbidden fields have no effect either.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'other people and fields') : second.error),
  });
}
