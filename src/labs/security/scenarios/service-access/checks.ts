import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { CheckResult } from '../../../../platform/types';
import { SECOND_REQUESTS, VISIBLE_REQUESTS, type RequestKind, type TestRequest } from './data';
import { decide, type Statement } from './policy';

const TITLES: [RequestKind, string, string][] = [
  ['work', 'The service can do its work', 'It can read messages and originals, and save thumbnails.'],
  ['originals', 'The service cannot change or delete originals', 'Only the website can write to photos/originals.'],
  ['invoices', 'The service cannot read invoices', 'The policy allows only the folders of the service.'],
  ['secrets', 'The service cannot read secrets', 'The payment key stays with the shop.'],
  ['other', 'All other access is denied', 'The policy allows nothing that the service does not need.'],
];

function checkRequests(statements: Statement[], requests: TestRequest[]): CheckResult[] {
  return TITLES.filter(([kind]) => requests.some((request) => request.kind === kind)).map(([kind, title, success]) => {
    const wrong = requests.find((request) => request.kind === kind && decide(statements, request).allowed !== (kind === 'work'));
    const problem = wrong && (kind === 'work'
      ? `The policy denies ${wrong.action} on ${wrong.resource}. The service needs this.`
      : `The policy allows ${wrong.action} on ${wrong.resource}.`);
    return checkResult(kind, title, problem ?? null, success);
  });
}

/** Checks the decisions of a policy. How it is written does not matter. */
export function checkPolicy(statements: Statement[]): CheckResult[] {
  return withSecondCheck(checkRequests(statements, VISIBLE_REQUESTS), {
    title: 'Other requests get the right decision',
    success: `The policy decides ${SECOND_REQUESTS.length} other requests correctly.`,
    findProblem: () => firstFailure(checkRequests(statements, SECOND_REQUESTS), 'other requests'),
  });
}
