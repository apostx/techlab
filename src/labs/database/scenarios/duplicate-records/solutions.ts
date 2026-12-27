/** Removes payments in cash as well, because GROUP BY puts all NULL values into one group. */
export const LOSES_CASH = `DELETE FROM payments
WHERE id NOT IN (
  SELECT MIN(id)
  FROM payments
  GROUP BY provider, provider_ref
);

CREATE UNIQUE INDEX payments_reference
ON payments (provider, provider_ref);
`;

/** Used by the unit tests and the browser tests. */
export const FIXED = LOSES_CASH.replace('WHERE id NOT IN', 'WHERE provider_ref IS NOT NULL\n  AND id NOT IN');
