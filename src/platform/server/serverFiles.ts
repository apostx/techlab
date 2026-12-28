/**
 * Files of the modeled server that no scenario shows. They run in QuickJS, next to the learner's code.
 * The model covers routes, middleware and responses in the style of Express. It has no network.
 */

/** Records what happens during one request. The database reports the rows that it returns with observe(). */
export const RECORDER_JS = `
let record;

export function startRecord() {
  record = { status: null, body: null, logs: [], error: null, observed: {}, sql: [], notes: [] };
  globalThis.record = record;
}

export const current = () => record;

export function observe(name, value) {
  (record.observed[name] ??= []).push(value);
}

/** For modeled parts such as a cache, which report what they did. */
export function note(value) {
  record.notes.push(value);
}

// A request can come with its own time. Without one, the clock shows the real time.
let time = null;
export const setTime = (value) => void (time = value);
const RealDate = Date;
globalThis.Date = class Date extends RealDate {
  constructor(...args) {
    if (args.length === 0 && time !== null) super(time);
    else super(...args);
  }
  static now() {
    return time ?? RealDate.now();
  }
};

const print = (value) => {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return String(value);
  return JSON.stringify(value) ?? String(value);
};
const log = (...values) => void record?.logs.push(values.map(print).join(' '));
globalThis.URL = class URL {
  constructor() { throw new Error('This small server has no URL class. Look at the text of the address instead'); }
};
globalThis.console = { log, info: log, warn: log, error: log, debug: log };
`;

export const APP_JS = `
import { current } from './recorder.js';

const layers = [];

function add(method, name, prefix) {
  return (...args) => {
    const path = typeof args[0] === 'function' ? null : args.shift();
    if (path !== null && typeof path !== 'string') throw new TypeError('app.' + name + '() needs a path as text, such as "/invoices/:id"');
    if (args.length === 0 || args.some((handler) => typeof handler !== 'function')) {
      throw new TypeError('app.' + name + '() needs a function that handles the request');
    }
    layers.push({ method, path, prefix, handlers: args });
    return app;
  };
}

export const app = {
  get: add('GET', 'get', false),
  post: add('POST', 'post', false),
  put: add('PUT', 'put', false),
  patch: add('PATCH', 'patch', false),
  delete: add('DELETE', 'delete', false),
  use: add(null, 'use', true),
};

const split = (path) => path.split('/').filter(Boolean);

function match(layer, request) {
  if (layer.method && layer.method !== request.method) return null;
  if (layer.path === null) return {};
  const pattern = split(layer.path);
  const parts = split(request.path);
  if (layer.prefix ? parts.length < pattern.length : parts.length !== pattern.length) return null;
  const params = {};
  for (const [i, part] of pattern.entries()) {
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(parts[i]);
    else if (part !== parts[i]) return null;
  }
  return params;
}

function createResponse(record) {
  let status = 200;
  const finish = (body) => {
    if (record.status !== null) throw new Error('Cannot set headers after they are sent to the client');
    record.status = status;
    record.body = body;
    return res;
  };
  const res = {
    get statusCode() { return status; },
    set statusCode(code) { status = code; },
    get headersSent() { return record.status !== null; },
    status(code) {
      if (!Number.isInteger(code) || code < 100 || code > 999) throw new RangeError('Invalid status code: ' + code);
      status = code;
      return res;
    },
    json: (body) => finish(JSON.stringify(body) ?? ''),
    send: (body) => finish(typeof body === 'string' ? body : JSON.stringify(body) ?? ''),
    end: (body) => finish(body === undefined ? '' : String(body)),
    sendStatus: (code) => res.status(code).send(String(code)),
    set: () => res,
    type: () => res,
  };
  return res;
}

export function handle(request) {
  const record = current();
  const res = createResponse(record);
  const [path, search = ''] = request.path.split('?');
  const query = Object.fromEntries(search.split('&').filter(Boolean).map((pair) => pair.split('=').map((part) => decodeURIComponent(part.replaceAll('+', ' ')))));
  const headers = Object.fromEntries(Object.entries(request.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  const req = { method: request.method, ip: request.ip, path, url: request.path, cookies: { ...request.cookies }, params: {}, query, headers, body: request.body, get: (name) => headers[name.toLowerCase()] };
  const steps = layers.flatMap((layer) => {
    const params = match(layer, req);
    return params ? layer.handlers.map((handler) => ({ handler, params })) : [];
  });

  const fail = (error) => {
    record.error ??= { text: String(error), stack: String(error?.stack ?? '') };
    if (record.status === null) res.status(500).json({ error: 'Internal server error' });
  };
  const next = (error) => {
    if (error) return fail(error);
    const step = steps.shift();
    if (!step) return void (record.status === null && res.status(404).json({ error: 'Cannot ' + req.method + ' ' + req.path }));
    req.params = step.params;
    try {
      const result = step.handler(req, res, next);
      if (typeof result?.then === 'function') result.then(undefined, fail);
    } catch (thrown) {
      fail(thrown);
    }
  };
  next();
}
`;

/** Reads the tables that data.js exports. Each table is an array of rows. */
export const DB_JS = `
import { observe } from './recorder.js';
import * as tables from './data.js';

function table(name, rows) {
  const read = (method, where, limit) => {
    if (typeof where !== 'object' || where === null) throw new TypeError(method + '() needs an object with columns and values, such as { id: 1 }');
    for (const column of Object.keys(where)) {
      if (rows.length > 0 && !(column in rows[0])) throw new Error('The table ' + name + ' has no column ' + column);
    }
    const found = rows.filter((row) => Object.entries(where).every(([column, value]) => row[column] === value)).slice(0, limit);
    for (const row of found) observe(name, row.id);
    return found.map((row) => ({ ...row }));
  };
  return {
    findOne: (where) => read('findOne', where, 1)[0] ?? null,
    findMany: (where = {}) => read('findMany', where, Infinity),
  };
}

export const db = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, table(name, rows)]));
`;

/** Runs SQL in SQLite. The functions have the same names as in node:sqlite and better-sqlite3. */
export const SQL_JS = `
import { current } from './recorder.js';

const runSql = globalThis.__sql;
delete globalThis.__sql;

function call(sql, params) {
  if (typeof sql !== 'string') throw new TypeError('The SQL statement must be a text');
  const named = params?.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0]);
  const values = named ? params[0] : params?.flat() ?? null;
  const { error, changed, off, ...result } = JSON.parse(runSql(sql, JSON.stringify(values)));
  current().sql.push({ sql, values: values ?? [], rows: result.rows?.length ?? 0, changes: changed, error: error ?? null });
  // Without power, nothing happens after this statement. The engine is stopped here.
  while (off);
  if (error) throw new Error(error);
  return result;
}

export const db = {
  prepare: (sql) => ({
    all: (...params) => call(sql, params).rows,
    get: (...params) => call(sql, params).rows[0],
    run: (...params) => {
      const { changes, lastInsertRowid } = call(sql, params);
      return { changes, lastInsertRowid };
    },
  }),
  exec: (sql) => void call(sql, null),
  transaction: (work) => (...args) => {
    call('BEGIN', null);
    try {
      const result = work(...args);
      call('COMMIT', null);
      return result;
    } catch (error) {
      call('ROLLBACK', null);
      throw error;
    }
  },
};
`;

export const MAIN_JS = `
import { setTime, startRecord } from './recorder.js';
import { handle } from './app.js';

startRecord();
globalThis.serve = (text) => {
  const request = JSON.parse(text);
  startRecord();
  setTime(request.time ?? null);
  handle(request);
};
`;
