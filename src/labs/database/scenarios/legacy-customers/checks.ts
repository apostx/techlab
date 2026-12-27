import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import { list, plural } from '../../../../platform/text';
import type { CheckResult } from '../../../../platform/types';
import type { SqlOutcome, SqlValue } from '../../engine/run';
import { SECOND_DATA, type OldRecord } from './data';

export interface Customer {
  id: number;
  name: string;
  email: string;
  joined: string | null;
  points: number;
}

/** What became of one old record. */
export interface Fate {
  record: OldRecord;
  /** Null if the old record has no usable address. */
  email: string | null;
  /** The customer from the table "moved". */
  customerId: number | null;
  /** The reason from the table "rejected". */
  rejected: string | null;
}

export interface Migrated {
  fates: Fate[];
  customers: Customer[];
}

export type Result = ({ ok: true } & Migrated) | { ok: false; error: string };

/** The rule from the table definition: the same address in lower case, without spaces, is the same person. */
const cleanEmail = (email: string | null) => (email?.includes('@') ? email.trim().toLowerCase() : null);

const cleanDate = (joined: string) => joined.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, '$3-$2-$1');

export function readResult(records: OldRecord[], outcome: SqlOutcome): Result {
  if (!outcome.ok) return { ok: false, error: `SQLite: ${outcome.error}` };
  const tables: SqlValue[][][] = [];
  for (const table of outcome.after) {
    if (!table.ok) return { ok: false, error: `This page cannot read the new tables any more. SQLite: ${table.error}` };
    tables.push(table.result?.rows ?? []);
  }
  const [customers, moved, rejected] = tables as [SqlValue[][], SqlValue[][], SqlValue[][]];
  return {
    ok: true,
    customers: customers.map(([id, name, email, joined, points]) => ({ id, name, email, joined, points }) as Customer),
    fates: records.map((record) => ({
      record,
      email: cleanEmail(record.email),
      customerId: (moved.find(([id]) => id === record.id)?.[1] as number | undefined) ?? null,
      rejected: (rejected.find(([id]) => id === record.id)?.[1] as string | undefined) ?? null,
    })),
  };
}

/** Old records of the same person, by their address. */
const groupByEmail = (fates: Fate[]) =>
  [...new Set(fates.flatMap(({ email }) => email ?? []))].map((email) => {
    const group = fates.filter((fate) => fate.email === email);
    return { email, group, records: group.map(({ record }) => record) };
  });

const records = (group: OldRecord[]) => `${group.length === 1 ? 'Record' : 'Records'} ${list(group.map(({ id }) => String(id)))}`;

function findUnclear({ fates, customers }: Migrated): string | null {
  for (const { record, email, customerId, rejected } of fates) {
    const who = `Record ${record.id} (${record.name})`;
    if (customerId === null && rejected === null) return `${who} is neither in moved nor in rejected.`;
    if (customerId !== null && rejected !== null) return `${who} is in both tables, moved and rejected.`;
    if (email === null && customerId !== null) return `${who} has no usable email address, but it was moved to customer ${customerId}.`;
    if (email !== null && rejected !== null) return `${who} has an email address, but it was rejected.`;
    if (rejected !== null && String(rejected).trim() === '') return `${who} was rejected without a reason.`;
    if (customerId !== null && !customers.some(({ id }) => id === customerId)) return `${who} was moved to customer ${customerId}, who does not exist.`;
  }
  const extra = customers.find(({ id }) => !fates.some(({ customerId }) => customerId === id));
  return extra ? `No old record belongs to customer ${extra.id} (${extra.name}).` : null;
}

function findTwice({ fates, customers }: Migrated): string | null {
  for (const { email, records: group } of groupByEmail(fates)) {
    const found = customers.filter((customer) => cleanEmail(customer.email) === email);
    if (found.length > 1) return `${records(group)} ${group.length === 1 ? 'belongs' : 'belong'} to one person, but became customers ${list(found.map(({ id }) => String(id)))}.`;
  }
  return null;
}

function findMixed({ fates, customers }: Migrated): string | null {
  for (const { id } of customers) {
    const people = groupByEmail(fates.filter(({ customerId }) => customerId === id));
    if (people.length > 1) return `Records ${list(people.map(({ records: group }) => String(group[0]!.id)))} have different email addresses, but they became one customer.`;
  }
  return null;
}

/** The new customer for each person. Records that were not moved are the subject of another check. */
const findCustomers = ({ fates, customers }: Migrated) =>
  groupByEmail(fates).flatMap(({ email, group, records: old }) => {
    const customer = customers.find(({ id }) => id === group.find(({ customerId }) => customerId !== null)?.customerId);
    return customer ? [{ email, old, customer }] : [];
  });

function findWrongField(migrated: Migrated): string | null {
  for (const { email, old, customer } of findCustomers(migrated)) {
    const who = `Customer ${customer.id} (${customer.name})`;
    if (customer.email !== email) return `${who} has the email “${customer.email}” instead of “${email}”.`;
    const joined = old.flatMap((record) => (record.joined === null ? [] : [cleanDate(record.joined)])).sort()[0] ?? null;
    if (customer.joined !== joined) return `${who} has ${customer.joined === null ? 'no date' : `the date ${customer.joined}`} instead of ${joined ?? 'no date'}.`;
    if (!old.some(({ name }) => name === customer.name)) return `${who} has a name that is in no old record of this person.`;
  }
  return null;
}

function findWrongPoints(migrated: Migrated): string | null {
  for (const { old, customer } of findCustomers(migrated)) {
    const expected = old.reduce((sum, { points }) => sum + points, 0);
    if (customer.points !== expected) return `${records(old)} had ${old.map(({ points }) => points).join(' + ')} points, but customer ${customer.id} has ${customer.points}.`;
  }
  return null;
}

/** Compares the new tables with the old records. The script itself is never read. */
export function checkMigrated(migrated: Migrated): CheckResult[] {
  return [
    checkResult('separate', 'Different people stay different customers', findMixed(migrated), 'Each email address has its own customer.'),
    checkResult('once', 'Each person is only one customer', findTwice(migrated), 'Records with the same address were joined.'),
    checkResult('clear', 'Every old record is moved or rejected', findUnclear(migrated), 'No record is missing, and each rejected one has a reason.'),
    checkResult('fields', 'Email, date and name follow the rules', findWrongField(migrated), 'The rules are in the definition of the table customers.'),
    checkResult('points', 'Nobody loses points', findWrongPoints(migrated), 'Each customer has the sum of all old records.'),
  ];
}

/** All acceptance checks for one run of the learner's script on both data sets. */
export function checkSolution(visible: Migrated, second: SqlOutcome): CheckResult[] {
  return withSecondCheck(checkMigrated(visible), {
    title: 'The same script works for other records',
    success: `${plural(SECOND_DATA.length, 'other record')} arrived where they belong.`,
    findProblem: () => {
      const result = readResult(SECOND_DATA, second);
      return result.ok ? firstFailure(checkMigrated(result), 'other records') : result.error;
    },
  });
}

/** Compares the old and the new tables in numbers, without looking at single records. */
export function reconcile({ fates, customers }: Migrated) {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const pointsOf = (group: Fate[]) => sum(group.map(({ record }) => record.points));
  const [moved, rejected] = [fates.filter(({ customerId }) => customerId !== null), fates.filter((fate) => fate.rejected !== null)];
  const points = { old: pointsOf(fates), moved: sum(customers.map((customer) => customer.points)), rejected: pointsOf(rejected) };
  return {
    records: { old: fates.length, moved: moved.length, rejected: rejected.length, missing: fates.length - moved.length - rejected.length },
    points: { ...points, missing: points.old - points.moved - points.rejected },
  };
}
