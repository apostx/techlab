/** Reads access policies and decides about requests, by the main rules of AWS IAM. */

export interface Statement {
  effect: 'Allow' | 'Deny';
  actions: string[];
  resources: string[];
}

export interface AccessRequest {
  action: string;
  resource: string;
}

export interface Decision {
  allowed: boolean;
  /** Index of the statement that decided. Null if no statement fits. */
  statement: number | null;
}

/** Says in the words of the learner what is wrong with a policy. */
export class PolicyError extends Error {}

function readList(value: unknown, field: string, where: string): string[] {
  const values = Array.isArray(value) ? value : [value];
  if (value === undefined || values.length === 0) throw new PolicyError(`${where} needs the field ${field}.`);
  if (values.some((item) => typeof item !== 'string' || item === '')) throw new PolicyError(`${where}: ${field} must be a text or a list of texts.`);
  return values as string[];
}

export function parsePolicy(source: string): Statement[] {
  let policy: unknown;
  try {
    policy = JSON.parse(source);
  } catch (error) {
    throw new PolicyError(`This is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof policy !== 'object' || policy === null || !('Statement' in policy)) throw new PolicyError('The policy needs the field Statement with a list of statements.');

  const statements = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
  return statements.map((statement, i) => {
    const where = `Statement ${i + 1}`;
    if (typeof statement !== 'object' || statement === null) throw new PolicyError(`${where} must be an object in braces.`);
    const unknown = Object.keys(statement).find((field) => !['Sid', 'Effect', 'Action', 'Resource'].includes(field));
    if (unknown) throw new PolicyError(`${where} has the field ${unknown}, which this exercise does not know. Use Sid, Effect, Action and Resource.`);
    const { Effect, Action, Resource } = statement as Record<string, unknown>;
    if (Effect !== 'Allow' && Effect !== 'Deny') throw new PolicyError(`${where}: Effect must be "Allow" or "Deny".`);
    const actions = readList(Action, 'Action', where);
    const wrong = actions.find((action) => action !== '*' && !/^[^:]+:[^:]+$/.test(action));
    if (wrong) throw new PolicyError(`${where}: the action “${wrong}” needs a service and a name, such as storage:GetObject.`);
    return { effect: Effect, actions, resources: readList(Resource, 'Resource', where) };
  });
}

/** In a pattern, * stands for any characters and ? for exactly one. */
function matches(pattern: string, value: string, flags = ''): boolean {
  const source = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.');
  return new RegExp(`^${source}$`, flags).test(value);
}

/** Capital letters make no difference in actions, but they do in resources. */
export const fits = (statement: Statement, { action, resource }: AccessRequest) => ({
  action: statement.actions.find((pattern) => matches(pattern, action, 'i')),
  resource: statement.resources.find((pattern) => matches(pattern, resource)),
});

export function decide(statements: Statement[], request: AccessRequest): Decision {
  const fitting = (effect: Statement['effect']) => statements.findIndex((statement) => {
    const found = fits(statement, request);
    return statement.effect === effect && found.action !== undefined && found.resource !== undefined;
  });
  const deny = fitting('Deny');
  if (deny >= 0) return { allowed: false, statement: deny };
  const allow = fitting('Allow');
  return allow >= 0 ? { allowed: true, statement: allow } : { allowed: false, statement: null };
}
