/** Finds the orders of a customer, but not in the right order. */
export const CUSTOMER_ONLY = 'CREATE INDEX orders_customer\nON orders (customer_id);\n';

/** Used by the unit tests and the browser tests. */
export const FIXED = 'CREATE INDEX orders_customer_time\nON orders (customer_id, placed_at);\n';
