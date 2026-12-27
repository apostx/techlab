import type { Lab, ScenarioSummary } from './types';

export const LABS: Lab[] = [
  {
    id: 'database',
    title: 'Database Lab',
    scenarios: [
      {
        id: 'missing-orders',
        title: 'Missing orders in a report',
        concepts: 'Tables, primary and foreign keys, JOINs',
        load: () => import('../labs/database/scenarios/missing-orders/MissingOrders'),
      },
      {
        id: 'sales-totals',
        title: 'Incorrect sales totals',
        concepts: 'Aggregation, grouping, duplicate rows',
        load: () => import('../labs/database/scenarios/sales-totals/SalesTotals'),
      },
      { id: 'slow-order-history', title: 'Slow order history API', concepts: 'Indexes, query execution plans, filtering and sorting', load: () => import('../labs/database/scenarios/slow-order-history/SlowOrderHistory') },
      { id: 'duplicate-records', title: 'Duplicate payment records', concepts: 'Unique constraints, data integrity', load: () => import('../labs/database/scenarios/duplicate-records/DuplicateRecords') },
      { id: 'account-balance', title: 'Inconsistent account balance', concepts: 'Transactions, atomicity, rollback', load: () => import('../labs/database/scenarios/account-balance/AccountBalance') },
      { id: 'concurrent-updates', title: 'Concurrent updates', concepts: 'Isolation, locking, lost updates', load: () => import('../labs/database/scenarios/concurrent-updates/ConcurrentUpdates') },
    ],
    branch: {
      title: 'Migration exercises',
      scenarios: [
        { id: 'evolve-schema', title: 'Evolve a database schema used by a running application', concepts: 'Schema migration, backfill, backward compatibility', load: () => import('../labs/database/scenarios/evolve-schema/EvolveSchema') },
        { id: 'legacy-customers', title: 'Consolidate legacy customer records', concepts: 'Data mapping, transformation, deduplication, reconciliation', load: () => import('../labs/database/scenarios/legacy-customers/LegacyCustomers') },
      ],
    },
  },
  {
    id: 'security',
    title: 'Cybersecurity Lab',
    scenarios: [
      {
        id: 'invoice-access',
        title: 'Customer can see another customer’s invoice',
        concepts: 'Authentication and authorization, object ownership, access control',
        load: () => import('../labs/security/scenarios/invoice-access/InvoiceAccess'),
      },
      { id: 'unsafe-search', title: 'Unsafe database search', concepts: 'Untrusted input, SQL injection, parameterized queries', load: () => import('../labs/security/scenarios/unsafe-search/UnsafeSearch') },
      { id: 'unsafe-comments', title: 'Unsafe comment rendering', concepts: 'Cross-site scripting, output encoding', load: () => import('../labs/security/scenarios/unsafe-comments/UnsafeComments') },
      { id: 'token-validation', title: 'Incorrect token validation', concepts: 'Sessions, JWT, signature and claim validation', load: () => import('../labs/security/scenarios/token-validation/TokenValidation') },
      { id: 'leaked-credential', title: 'Leaked application credential', concepts: 'Secret management, credential rotation', load: () => import('../labs/security/scenarios/leaked-credential/LeakedCredential') },
      { id: 'service-access', title: 'Overly permissive service access', concepts: 'IAM, least privilege', load: () => import('../labs/security/scenarios/service-access/ServiceAccess') },
    ],
  },
];

export const allScenarios = (lab: Lab): ScenarioSummary[] => [...lab.scenarios, ...(lab.branch?.scenarios ?? [])];

export const scenarioPath = (lab: Lab, scenario: ScenarioSummary) => `/${lab.id}/${scenario.id}`;

export const progressKey = (lab: Lab, scenario: ScenarioSummary) => `${lab.id}/${scenario.id}`;
