const steps = (first: string, second: string, third: string) => `-- step 1: before v2 starts, v1 is running
${first}

-- step 2: v1 is gone, only v2 is running
${second}

-- step 3: v2 is gone, only v3 is running
${third}
`;

const ADD = 'ALTER TABLE orders ADD COLUMN total_cents INTEGER;';
const FILL = 'UPDATE orders SET total_cents = ROUND(total * 100)\nWHERE total_cents IS NULL;';
const DROP = 'ALTER TABLE orders DROP COLUMN total;';

/** Copies the totals while v1 still saves orders without the new column. */
export const FILLED_TOO_EARLY = steps(`${ADD}\n${FILL}`, '', DROP);

/** Used by the unit tests and the browser tests. */
export const FIXED = steps(ADD, FILL, DROP);
