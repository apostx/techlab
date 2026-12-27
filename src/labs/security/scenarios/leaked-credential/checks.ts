import { checkResult } from '../../../../platform/checks';
import { list } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';

/** The state after one step of the plan. */
export interface Step {
  label: string;
  keys: { id: string; name: string; active: boolean }[];
  /** Id of the key that the running server uses. Null if it has none, or one that the provider does not know. */
  serverKey: string | null;
  /** Latest version of config.json. */
  config: string;
  /** Ids of the keys in this version. */
  configKeys: string[];
  customersPay: boolean;
  /** Ids of the active keys that the stranger knows. */
  strangerKeys: string[];
  accountingWorks: boolean;
}

export const readSteps = (body: string | null): Step[] => JSON.parse(body ?? '[]');

function paymentProblem(steps: Step[]): string | null {
  const index = steps.findIndex((step) => !step.customersPay);
  if (index < 0) return null;
  const { label, serverKey } = steps[index]!;
  const reason = serverKey ? `The server still uses ${serverKey}, which is revoked.` : 'The server has no key of the provider.';
  return `Payments fail after step ${index}, “${label}”. ${reason}`;
}

/** Checks the state after every step. The plan itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  const end = steps.at(-1)!;
  const revoked = steps.findIndex((step) => !step.accountingWorks);
  return [
    checkResult('payments', 'Customers can pay after every step', paymentProblem(steps), 'The server always had a working key.'),
    checkResult(
      'stranger',
      'The stranger has no working key at the end',
      end.strangerKeys.length > 0 ? `The stranger can still use ${list(end.strangerKeys)}.` : null,
      'The provider refuses every key that the stranger knows.',
    ),
    checkResult(
      'config',
      'The latest config.json contains no key',
      end.configKeys.length > 0 ? `The file contains the secret of ${list(end.configKeys)}.` : null,
      'The next person who copies the code gets no key with it.',
    ),
    checkResult(
      'accounting',
      'The accounting keeps its access',
      revoked >= 0 ? `Step ${revoked}, “${steps[revoked]!.label}”, stopped the access of the accounting.` : null,
      'The office can still read the list of payments with key-2.',
    ),
  ];
}
