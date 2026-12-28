import { START_JS } from './data';

/** Checks who owns the order and how much it costs, but sends the invoice wherever the model says. */
export const TRUSTS_ADDRESS = START_JS
  .replace("import { sendMail } from './mail.js';\n", "import { sendMail } from './mail.js';\n\nconst REFUND_LIMIT = 5000; // cents\n")
  .replace('input.customerId', 'customer.id')
  .replaceAll('findOrder(input.orderId)', 'findOrder(input.orderId, customer)')
  .replace("such order' };\n\n    db", "such order' };\n    if (order.price > REFUND_LIMIT) {\n      return { error: 'A person has to decide this' };\n    }\n\n    db")
  .replace('function findOrder(id)', 'function findOrder(id, customer)')
  .replace('SELECT id, product, price FROM orders WHERE id = ?\n  `).get(id)', 'SELECT id, product, price\n    FROM orders\n    WHERE id = ? AND customer_id = ?\n  `).get(id, customer.id)');

/** Used by the unit tests and the browser tests. */
export const FIXED = TRUSTS_ADDRESS.replace('to: input.email', 'to: customer.email');
