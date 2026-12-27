const DATE = `CASE
    WHEN joined LIKE '__.__.____'
    THEN SUBSTR(joined, 7) || '-'
      || SUBSTR(joined, 4, 2) || '-'
      || SUBSTR(joined, 1, 2)
    ELSE joined
  END`;

const MOVED_AND_REJECTED = `
INSERT INTO moved (old_id, customer_id)
SELECT old.id, customers.id
FROM old_customers AS old
JOIN customers
  ON customers.email = LOWER(TRIM(old.email));

INSERT INTO rejected (old_id, reason)
SELECT id, 'no email address'
FROM old_customers
WHERE id NOT IN (SELECT old_id FROM moved);
`;

/** Finds the duplicates, but keeps only the first record of each person. */
export const KEEPS_FIRST = `INSERT OR IGNORE INTO customers
  (name, email, joined, points)
SELECT name, LOWER(TRIM(email)), ${DATE}, points
FROM old_customers
WHERE email LIKE '%@%'
ORDER BY id;
${MOVED_AND_REJECTED}`;

/** Used by the unit tests and the browser tests. */
export const FIXED = `INSERT INTO customers
  (name, email, joined, points)
SELECT
  MIN(name),
  LOWER(TRIM(email)),
  MIN(${DATE}),
  SUM(points)
FROM old_customers
WHERE email LIKE '%@%'
GROUP BY LOWER(TRIM(email));
${MOVED_AND_REJECTED}`;
