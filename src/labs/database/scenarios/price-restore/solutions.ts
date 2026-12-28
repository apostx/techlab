/** Used by the unit tests and the browser tests. */
export const FIXED = `UPDATE products
SET price = COALESCE(
  (SELECT price_log.price
   FROM price_log
   WHERE price_log.product_id = products.id
   ORDER BY changed_at DESC
   LIMIT 1),
  (SELECT backup_products.price
   FROM backup_products
   WHERE backup_products.id = products.id)
);
`;

/** Brings back the prices of last night, and loses the changes of today. */
export const ONLY_BACKUP = `UPDATE products
SET price = (
  SELECT backup_products.price
  FROM backup_products
  WHERE backup_products.id = products.id
)
WHERE id IN (SELECT id FROM backup_products);
`;
