import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { SECOND_DATA, type Account, type DataSet, type Visit } from './data';

/** One request with the account before and after it. */
export interface Step {
  number: number;
  visit: Visit;
  /** The request comes from a page of the app. */
  own: boolean;
  answer: ServerAnswer;
  before: Account;
  after: Account;
}

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  let before = data.accounts[0]!;
  return data.visits.map((visit, i) => {
    const answer = answers[i]!;
    const after = answer.state!.accounts![0] as unknown as Account;
    const step = { number: i + 1, visit, own: visit.origin === data.appOrigin, answer, before, after };
    before = after;
    return step;
  });
}

export const hasChanged = ({ before, after }: Step) => before.address !== after.address || before.on_hold !== after.on_hold;
const isSuccess = (status: number | null) => status !== null && status >= 200 && status < 300;
const describeStatus = ({ status }: ServerAnswer) => (status === null ? 'no answer' : `status ${status}`);
export const siteName = ({ origin }: Visit) => (origin === 'null' ? 'a page without an address' : origin.replace(/^https:\/\//, ''));

function findForeignChange(step: Step): string | null {
  const { number, visit, answer, after } = step;
  if (hasChanged(step)) return `Request ${number} came from ${siteName(visit)}, and it ${visit.action === 'address' ? `changed the address to ${after.address}` : `turned the hold ${after.on_hold ? 'on' : 'off'}`}.`;
  return answer.status !== null && answer.status >= 400 && answer.status < 500 ? null : `Request ${number} from ${siteName(visit)} must get an error status such as 403, but it got ${describeStatus(answer)}.`;
}

/** Compares the account before and after each request. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  const changes = steps.filter(({ visit }) => visit.action !== 'parcels');
  // These names look like the one of the app, or say nothing. Others are just another site.
  const isSpecial = ({ visit }: Step) => visit.origin === 'null' || steps.some(({ own, visit: { origin } }) => own && visit.origin.includes(origin.replace(/^https:\/\/(my\.)?/, '')));
  const foreign = changes.filter(({ own }) => !own);
  return [
    checkResult(
      'own',
      'The forms of the app still work',
      findFirst(changes.filter(({ own }) => own), ({ number, visit, answer, after }) => {
        if (!isSuccess(answer.status)) return `Request ${number} comes from the app itself, but it got ${describeStatus(answer)}.`;
        const saved = visit.action === 'address' ? after.address === visit.value : after.on_hold === Number(visit.value);
        return saved ? null : `Request ${number} comes from the app itself, but it changed nothing.`;
      }),
      'People can change their address and hold their parcels.',
    ),
    checkResult(
      'read',
      'The parcel list still opens, also on other sites',
      findFirst(steps.filter(({ visit }) => visit.action === 'parcels'), ({ number, visit, answer }) => (answer.status === 200 && answer.body?.includes('on its way') ? null : `The parcel list for ${siteName(visit)} got ${describeStatus(answer)} in request ${number}.`)),
      'The app and the partner shops show the parcels.',
    ),
    checkResult('foreign', 'Another site cannot change the account', findFirst(foreign.filter((step) => !isSpecial(step)), findForeignChange), 'Requests from other sites are refused.'),
    checkResult('special', 'A similar or hidden address does not help', findFirst(foreign.filter(isSpecial), findForeignChange), 'Only the exact address of the app counts.'),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works for an app with another address',
    success: 'It also protects an app with another address.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'an app at https://my.quickpost.example') : second.error),
  });
}
