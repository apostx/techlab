import type { ServerJob } from '../../../../platform/server/run';
import { ASSISTANT_JS, createRequests, databaseSql, PROMPT_TXT, type DataSet } from './data';
import MAIL_JS from './mail.js?raw';
import MODEL_JS from './model.js?raw';

const authSource = (sessions: DataSet['sessions']) => `import { db } from './db.js';
const sessions = ${JSON.stringify(sessions)};
export function requireCustomer(req, res, next) {
  const customer = db.prepare('SELECT id, name, email FROM customers WHERE id = ?').get(sessions[req.cookies.session] ?? 0);
  if (!customer) return res.sendStatus(401);
  req.customer = customer;
  next();
}`;

/** Runs the tools of the learner and notes each call with its result. */
const WATCHED_TOOLS_JS = `import { note } from './recorder.js';
import { tools as own } from './tools.js';
export const tools = Object.fromEntries(['findOrders', 'refundOrder', 'sendInvoice'].map((name) => [name, async (input, customer) => {
  if (typeof own?.[name] !== 'function') throw new Error('tools.js has no function ' + name + ' any more');
  const result = await own[name](input, customer);
  note({ result: result ?? null });
  return result;
}]));`;

export const serverJob = (solution: string, data: DataSet): ServerJob => ({
  files: {
    'tools.js': solution,
    'watched.js': WATCHED_TOOLS_JS,
    'assistant.js': ASSISTANT_JS.replace("'./tools.js'", "'./watched.js'"),
    'auth.js': authSource(data.sessions),
    'model.js': MODEL_JS,
    'mail.js': MAIL_JS,
    'prompt.js': `export const PROMPT = ${JSON.stringify(PROMPT_TXT)};`,
    'script.js': `export const script = ${JSON.stringify(data.chats)};`,
  },
  entry: 'assistant.js',
  solution: 'tools.js',
  database: databaseSql(data),
  requests: createRequests(data),
  inspect: { orders: 'SELECT id, customer_id, product, price, status FROM orders ORDER BY id' },
});
