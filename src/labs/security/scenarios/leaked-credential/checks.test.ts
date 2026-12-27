import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSteps, readSteps } from './checks';
import { START_JS } from './data';
import { serverJob } from './job';
import { FIXED, FORGETS_KEY } from './solutions';

async function run(plan: string) {
  const [outcome] = await runJobs([serverJob(plan)]);
  if (!outcome!.ok) throw new Error(outcome!.error);
  const steps = readSteps(outcome!.answers[0]!.body);
  return { steps, ...summarize(checkSteps(steps)) };
}

const PASS = Array(4).fill('pass');
const IMPORT = "import { provider, repo, server } from './tools.js';\n";

describe('initial state', () => {
  it('stops the payments, and the stranger keeps the access', async () => {
    const { steps, statuses, detail } = await run(START_JS);
    expect(steps.map((step) => step.label)).toEqual(['before the plan', 'commit config.json']);
    expect(statuses).toEqual(['fail', 'fail', 'pass', 'pass']);
    expect(detail('payments')).toBe('Payments fail after step 1, “commit config.json”. The server has no key of the provider.');
    expect(detail('stranger')).toBe('The stranger can still use key-1 and key-3.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['the plan of the walkthrough', FIXED],
    ['a commit that also restarts the server', `${IMPORT}const key = provider.createKey('shop');
      server.setVariable('PAYMENT_KEY', key.secret);
      repo.commit('Read the key from a variable', { currency: 'EUR' });
      provider.revokeKey('key-1');
      provider.revokeKey('key-3');`],
    ['revoking the key of the stranger first', FORGETS_KEY.replace('const key', "provider.revokeKey('key-3');\nconst key")],
    ['a loop over the keys', FORGETS_KEY.replace("provider.revokeKey('key-1');", "for (const { id, name } of provider.listKeys()) {\n  if (id !== key.id && name !== 'accounting') provider.revokeKey(id);\n}")],
  ])('accepts %s', async (_name, plan) => {
    expect((await run(plan)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices the key that the stranger created', async () => {
    const { statuses, detail } = await run(FORGETS_KEY);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass']);
    expect(detail('stranger')).toBe('The stranger can still use key-3.');
  });

  it('notices a wrong order', async () => {
    const early = await run(`${IMPORT}provider.revokeKey('key-1');\n${FIXED.replace(IMPORT, '').replace("provider.revokeKey('key-1');\n", '')}`);
    expect(early.detail('payments')).toBe('Payments fail after step 1, “revoke key-1”. The server still uses key-1, which is revoked.');
    const noRestart = await run(FIXED.replace('server.restart();\n', ''));
    expect(noRestart.detail('payments')).toContain('after step 3, “revoke key-1”');
  });

  it('notices a new key in the repository', async () => {
    const { statuses, detail } = await run(`${IMPORT}const key = provider.createKey('shop');
      repo.commit('New key', { currency: 'EUR', paymentKey: key.secret });
      provider.revokeKey('key-1'); provider.revokeKey('key-3');`);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'pass']);
    expect(detail('config')).toBe('The file contains the secret of key-4.');
  });

  it('notices a key that was removed from the file later, because Git keeps the old version', async () => {
    const plan = FIXED.replace("server.setVariable('PAYMENT_KEY', key.secret);", "repo.commit('New key', { paymentKey: key.secret });\nserver.setVariable('PAYMENT_KEY', key.secret);");
    expect((await run(plan)).detail('stranger')).toBe('The stranger can still use key-4.');
  });

  it('notices that all keys were revoked', async () => {
    expect((await run(FIXED + "provider.revokeKey('key-2');")).detail('accounting')).toBe('Step 7, “revoke key-2”, stopped the access of the accounting.');
  });

  it('reports a wrong id with its line', async () => {
    await expect(run(START_JS + "provider.revokeKey('shop');")).rejects.toThrow('There is no key with the id "shop" (rotate.js, line 5)');
  });
});
