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
        task: 'List every order of the week once, with a customer name.',
        load: () => import('../labs/database/scenarios/missing-orders/MissingOrders'),
      },
      {
        id: 'sales-totals',
        title: 'Incorrect sales totals',
        concepts: 'Aggregation, grouping, duplicate rows',
        task: 'Show the right orders, items and revenue for each country.',
        load: () => import('../labs/database/scenarios/sales-totals/SalesTotals'),
      },
      {
        id: 'slow-order-history',
        title: 'Slow order history API',
        concepts: 'Indexes, query execution plans, filtering and sorting',
        task: 'Read at most 100 rows for a page and return the same orders.',
        load: () => import('../labs/database/scenarios/slow-order-history/SlowOrderHistory'),
      },
      {
        id: 'duplicate-records',
        title: 'Duplicate payment records',
        concepts: 'Unique constraints, data integrity',
        task: 'Remove the extra rows and stop new ones, but keep every real payment.',
        load: () => import('../labs/database/scenarios/duplicate-records/DuplicateRecords'),
      },
      {
        id: 'account-balance',
        title: 'Inconsistent account balance',
        concepts: 'Transactions, atomicity, rollback',
        task: 'Make each transfer happen completely or not at all.',
        load: () => import('../labs/database/scenarios/account-balance/AccountBalance'),
      },
      {
        id: 'concurrent-updates',
        title: 'Concurrent updates',
        concepts: 'Isolation, locking, lost updates',
        task: 'Keep the stock right when two orders arrive at the same time.',
        load: () => import('../labs/database/scenarios/concurrent-updates/ConcurrentUpdates'),
      },
      {
        id: 'evolve-schema',
        title: 'Evolve a database schema used by a running application',
        concepts: 'Schema migration, backfill, backward compatibility',
        task: 'Change how totals are stored while customers keep ordering.',
        load: () => import('../labs/database/scenarios/evolve-schema/EvolveSchema'),
      },
      {
        id: 'legacy-customers',
        title: 'Consolidate legacy customer records',
        concepts: 'Data mapping, transformation, deduplication, reconciliation',
        task: 'Make one customer from each email address, and lose no points.',
        load: () => import('../labs/database/scenarios/legacy-customers/LegacyCustomers'),
      },
      {
        id: 'query-per-order',
        title: 'Too many queries for one page',
        concepts: 'Queries per page, JOIN, round trips',
        task: 'Load a page with at most three queries, also on a busy day.',
        load: () => import('../labs/database/scenarios/query-per-order/QueryPerOrder'),
      },
      {
        id: 'moving-pages',
        title: 'Orders missing from an endless list',
        concepts: 'Pagination, OFFSET, stable sorting',
        task: 'Show every order once while others arrive and disappear.',
        load: () => import('../labs/database/scenarios/moving-pages/MovingPages'),
      },
      {
        id: 'connection-pool',
        title: 'A server that stops answering',
        concepts: 'Connection pool, error paths',
        task: 'Keep the server answering, also after bookings that fail.',
        load: () => import('../labs/database/scenarios/connection-pool/ConnectionPool'),
      },
      {
        id: 'stale-cache',
        title: 'Old prices after a change',
        concepts: 'Cache, keys, time to live',
        task: 'Show new prices at once, and keep using the cache.',
        load: () => import('../labs/database/scenarios/stale-cache/StaleCache'),
      },
      {
        id: 'price-restore',
        title: 'One wrong statement changed all prices',
        concepts: 'Backup, recovery, change log',
        task: 'Bring the right prices back without losing the changes of today.',
        load: () => import('../labs/database/scenarios/price-restore/PriceRestore'),
      },
    ],
  },
  {
    id: 'security',
    title: 'Cybersecurity Lab',
    scenarios: [
      {
        id: 'invoice-access',
        title: 'Customer can see another customer’s invoice',
        concepts: 'Authentication and authorization, object ownership, access control',
        task: 'Show customers the invoices of their own company and no others.',
        load: () => import('../labs/security/scenarios/invoice-access/InvoiceAccess'),
      },
      {
        id: 'unsafe-search',
        title: 'Unsafe database search',
        concepts: 'Untrusted input, SQL injection, parameterized queries',
        task: 'Return the right products for any search text, and nothing else.',
        load: () => import('../labs/security/scenarios/unsafe-search/UnsafeSearch'),
      },
      {
        id: 'unsafe-comments',
        title: 'Unsafe comment rendering',
        concepts: 'Cross-site scripting, output encoding',
        task: 'Show each comment exactly as its author typed it.',
        load: () => import('../labs/security/scenarios/unsafe-comments/UnsafeComments'),
      },
      {
        id: 'token-validation',
        title: 'Incorrect token validation',
        concepts: 'Sessions, JWT, signature and claim validation',
        task: 'Accept only tokens that the sign-in service issued for this app.',
        load: () => import('../labs/security/scenarios/token-validation/TokenValidation'),
      },
      {
        id: 'leaked-credential',
        title: 'Leaked application credential',
        concepts: 'Secret management, credential rotation',
        task: 'Lock the stranger out while customers can still pay.',
        load: () => import('../labs/security/scenarios/leaked-credential/LeakedCredential'),
      },
      {
        id: 'service-access',
        title: 'Overly permissive service access',
        concepts: 'IAM, least privilege',
        task: 'Allow what the service needs, and deny everything else.',
        load: () => import('../labs/security/scenarios/service-access/ServiceAccess'),
      },
      {
        id: 'profile-update',
        title: 'A profile form that makes admins',
        concepts: 'Mass assignment, allowed fields',
        task: 'Let people change their name, phone and city, and nothing else.',
        load: () => import('../labs/security/scenarios/profile-update/ProfileUpdate'),
      },
      {
        id: 'foreign-form',
        title: 'Another website changes the account',
        concepts: 'CSRF, cookies, Origin',
        task: 'Accept changes only from pages of the app itself.',
        load: () => import('../labs/security/scenarios/foreign-form/ForeignForm'),
      },
      {
        id: 'sign-in-attempts',
        title: 'Unlimited password guesses',
        concepts: 'Brute force, account lock, status 429',
        task: 'Lock an account for 15 minutes after three wrong passwords.',
        load: () => import('../labs/security/scenarios/sign-in-attempts/SignInAttempts'),
      },
      {
        id: 'file-download',
        title: 'Downloads from outside the folder',
        concepts: 'Path traversal, file paths',
        task: 'Offer all files of one folder, and no other file on the server.',
        load: () => import('../labs/security/scenarios/file-download/FileDownload'),
      },
      {
        id: 'assistant-tools',
        title: 'An AI assistant that breaks its rules',
        concepts: 'Prompt injection, tool calls',
        task: 'Make the rules hold, whatever the model asks for.',
        load: () => import('../labs/security/scenarios/assistant-tools/AssistantTools'),
      },
    ],
  },
];

export const labPath = (lab: Lab) => `/${lab.id}`;

export const scenarioPath = (lab: Lab, scenario: ScenarioSummary) => `/${lab.id}/${scenario.id}`;

export const progressKey = (lab: Lab, scenario: ScenarioSummary) => `${lab.id}/${scenario.id}`;
