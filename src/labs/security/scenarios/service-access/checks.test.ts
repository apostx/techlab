import { describe, expect, it } from 'vitest';
import { summarize } from '../../../../platform/server/testing';
import { checkPolicy } from './checks';
import { START_JSON } from './data';
import { decide, parsePolicy } from './policy';
import { FIXED, WHOLE_BUCKET } from './solutions';

const run = (source: string) => summarize(checkPolicy(parsePolicy(source)));
const policy = (...statements: object[]) => JSON.stringify({ Statement: statements });
const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('allows everything', () => {
    const { statuses, detail } = run(START_JSON);
    expect(statuses).toEqual(['pass', 'fail', 'fail', 'fail', 'waiting']);
    expect(detail('originals')).toBe('The policy allows storage:PutObject on photos/originals/cat.jpg.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['three statements', FIXED],
    ['one statement for each action, and a name', policy(
      { Sid: 'Messages', Effect: 'Allow', Action: 'queue:receiveMessage', Resource: 'uploads' },
      { Effect: 'Allow', Action: ['queue:DeleteMessage'], Resource: ['uploads'] },
      { Effect: 'Allow', Action: 'storage:GetObject', Resource: ['photos/originals/*'] },
      { Effect: 'Allow', Action: 'storage:PutObject', Resource: 'photos/thumbnails/*' },
    )],
    ['an additional Deny', JSON.stringify({ Statement: [...JSON.parse(FIXED).Statement, { Effect: 'Deny', Action: 'secrets:*', Resource: '*' }] })],
  ])('accepts %s', (_name, source) => {
    expect(run(source).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a resource that is too wide', () => {
    const { statuses, detail } = run(WHOLE_BUCKET);
    expect(statuses).toEqual(['pass', 'fail', 'pass', 'pass', 'waiting']);
    expect(detail('originals')).toContain('storage:PutObject on photos/originals/cat.jpg');
  });

  it('notices a policy that denies only the visible requests', () => {
    const { statuses, detail } = run(policy(
      { Effect: 'Allow', Action: '*', Resource: '*' },
      { Effect: 'Deny', Action: ['storage:PutObject', 'storage:DeleteObject'], Resource: 'photos/originals/*' },
      { Effect: 'Deny', Action: '*', Resource: ['invoices/*', 'payment-key'] },
    ));
    expect(statuses).toEqual(PASS.with(4, 'fail'));
    expect(detail('second')).toBe('With other requests, this check fails: All other access is denied. The policy allows storage:DeleteObject on photos/thumbnails/cat.jpg.');
  });

  it('notices missing rights and a folder without a slash', () => {
    expect(run(FIXED.replace('"queue:DeleteMessage"', '"queue:SendMessage"')).detail('work')).toBe('The policy denies queue:DeleteMessage on uploads. The service needs this.');
    expect(run(FIXED.replace('photos/thumbnails/*', 'photos/thumbnails*')).detail('second')).toContain('photos/thumbnails-old/cat.jpg');
    expect(run(FIXED.replace('photos/thumbnails/*', 'photos/thumbnails/*.jpg')).detail('second')).toContain('denies storage:PutObject on photos/thumbnails/2026/06/lake.png');
  });

  it('gives Deny the priority over Allow, in any order', () => {
    const request = { action: 'storage:GetObject', resource: 'a' };
    const allow = { Effect: 'Allow', Action: '*', Resource: '*' };
    const deny = { Effect: 'Deny', Action: 'storage:Get?bject', Resource: 'a' };
    expect(decide(parsePolicy(policy(allow, deny)), request)).toEqual({ allowed: false, statement: 1 });
    expect(decide(parsePolicy(policy(deny, allow)), request)).toEqual({ allowed: false, statement: 0 });
    expect(decide([], request)).toEqual({ allowed: false, statement: null });
  });

  it.each([
    ['{', 'not valid JSON'],
    ['{}', 'needs the field Statement'],
    [policy({ Effect: 'allow', Action: '*', Resource: '*' }), 'Effect must be "Allow" or "Deny"'],
    [policy({ Effect: 'Allow', Action: '*' }), 'Statement 1 needs the field Resource'],
    [policy({ Effect: 'Allow', Action: 'GetObject', Resource: '*' }), 'needs a service and a name'],
    [policy({ Effect: 'Allow', Actions: '*', Resource: '*' }), 'has the field Actions'],
  ])('explains the problem in %s', (source, message) => {
    expect(() => parsePolicy(source)).toThrow(message);
  });
});
