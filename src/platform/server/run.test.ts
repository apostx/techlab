import variant from '@jitl/quickjs-wasmfile-release-sync';
import initSqlJs from 'sql.js';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import { describe, expect, it } from 'vitest';
import { runServer, STOPPED } from './run';

const engines = { createEngine: () => newQuickJSWASMModuleFromVariant(variant) };
const TIME_LIMIT_MS = 200;

const serve = (code: string, ...paths: string[]) =>
  runServer(engines, {
    files: { 'routes.js': `import { app } from './app.js';\n${code}` },
    entry: 'routes.js',
    requests: (paths.length > 0 ? paths : ['/']).map((path) => ({ method: 'GET', path, cookies: { session: 'abc' } })),
  }, TIME_LIMIT_MS);

const answers = async (code: string, ...paths: string[]) => {
  const outcome = await serve(code, ...paths);
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.answers;
};

describe('runServer', () => {
  it('matches routes and passes params and cookies', async () => {
    const code = "app.get('/a/:id', (req, res) => res.json({ id: req.params.id, session: req.cookies.session }));";
    expect(await answers(code, '/a/7', '/b')).toMatchObject([
      { status: 200, body: '{"id":"7","session":"abc"}' },
      { status: 404, body: '{"error":"Cannot GET /b"}' },
    ]);
  });

  it('runs middleware in order and stops when it answers', async () => {
    const code = `
      app.use((req, res, next) => { req.user = 'Ada'; next(); });
      app.get('/', (req, res, next) => req.user === 'Ada' ? next() : res.sendStatus(401), (req, res) => res.status(201).send(req.user));`;
    expect(await answers(code)).toMatchObject([{ status: 201, body: 'Ada' }]);
  });

  it('waits for async handlers', async () => {
    const code = "app.get('/', async (req, res) => { const name = await Promise.resolve('Ada'); res.json(name); });";
    expect(await answers(code)).toMatchObject([{ status: 200, body: '"Ada"' }]);
  });

  it('answers 500 for unhandled errors and names the line', async () => {
    const sync = "app.get('/', (req, res) => {\n  res.json(req.user.id);\n});";
    expect((await answers(sync))[0]).toMatchObject({ status: 500, error: expect.stringMatching(/^TypeError: .*\(routes\.js, line 3\)$/) });
    expect((await answers("app.get('/', async () => { throw new Error('no'); });"))[0]).toMatchObject({ status: 500, error: 'Error: no (routes.js, line 2)' });
  });

  it('keeps the first answer when a handler answers twice', async () => {
    const [answer] = await answers("app.get('/', (req, res) => { res.status(403).json({}); res.json('secret'); });");
    expect(answer).toMatchObject({ status: 403, body: '{}', error: expect.stringContaining('Cannot set headers after they are sent') });
  });

  it('reports a request without an answer, and what the code logged', async () => {
    expect(await answers("app.get('/', (req) => { console.log('path', req.path, { a: 1 }); });")).toMatchObject([{ status: null, logs: ['path / {"a":1}'] }]);
  });

  it('explains why a server cannot start', async () => {
    expect(await serve("app.get('/', (req, res) => {")).toEqual({ ok: false, error: expect.stringMatching(/^SyntaxError: .*\(routes\.js, line \d\)$/) });
    expect(await serve("import './missing.js';")).toEqual({ ok: false, error: expect.stringContaining('There is no file missing.js') });
    expect(await serve("app.get('/');")).toEqual({ ok: false, error: expect.stringContaining('app.get() needs a function') });
  });

  it('stops endless loops, also in a handler', async () => {
    expect(await serve('while (true) {}')).toEqual({ ok: false, error: STOPPED });
    expect(await serve("app.get('/', () => { while (true) {} });")).toEqual({ ok: false, error: STOPPED });
    expect(await serve("app.get('/', async () => { await null; while (true) {} });")).toEqual({ ok: false, error: STOPPED });
  });

  it('can start again after code that fails in unusual ways', async () => {
    for (const code of [
      'const a = {}; a.self = a; throw a;',
      'throw null;',
      'await Promise.reject(new Error("late"));',
      'const list = []; while (true) list.push(new Array(100000).fill(1));',
      'const f = () => f() + 1; f();',
      "app.get('/', async (req, res) => { await new Promise(() => {}); res.json(1); });",
      "export { x } from './routes.js';",
    ]) {
      const outcome = await serve(code);
      if (!outcome.ok) expect(outcome.error).toMatch(/\w/);
    }
    expect(await answers("app.get('/', (req, res) => res.json(1));")).toMatchObject([{ status: 200, body: '1' }]);
  }, 20_000); // Filling the memory alone takes about three seconds.

  it('gives a request its own time', async () => {
    const code = "app.get('/', (req, res) => res.json([Date.now(), new Date().toISOString(), new Date(0).getTime(), new Date() instanceof Date]));";
    const outcome = await runServer(engines, {
      files: { 'routes.js': `import { app } from './app.js';\n${code}` },
      entry: 'routes.js',
      requests: [{ method: 'GET', path: '/', cookies: {}, time: Date.UTC(2026, 4, 9, 8, 30) }, { method: 'GET', path: '/', cookies: {} }],
    });
    const [first, second] = outcome.ok ? outcome.answers.map(({ body }) => JSON.parse(body!)) : [];
    expect(first).toEqual([Date.UTC(2026, 4, 9, 8, 30), '2026-05-09T08:30:00.000Z', 0, true]);
    expect(Math.abs(second[0] - Date.now())).toBeLessThan(60_000);
  });

  it('reads the tables of data.js and reports the rows that were read', async () => {
    const outcome = await runServer(engines, {
      files: {
        'data.js': "export const invoices = [{ id: 1, customerId: 7 }, { id: 2, customerId: 8 }, { id: 3, customerId: 7 }];",
        'routes.js': `import { app } from './app.js';
import { db } from './db.js';
app.get('/one', (req, res) => res.json(db.invoices.findOne({ id: 2 })));
app.get('/none', (req, res) => res.json(db.invoices.findOne({ id: 2, customerId: 7 })));
app.get('/many', (req, res) => res.json(db.invoices.findMany({ customerId: 7 }).length));
app.get('/number', (req, res) => res.json(db.invoices.findOne(2)));
app.get('/column', (req, res) => res.json(db.invoices.findOne({ customer: 7 })));`,
      },
      entry: 'routes.js',
      requests: ['/one', '/none', '/many', '/number', '/column'].map((path) => ({ method: 'GET', path, cookies: {} })),
    });
    expect(outcome).toMatchObject({
      ok: true,
      answers: [
        { body: '{"id":2,"customerId":8}', observed: { invoices: [2] } },
        { body: 'null', observed: {} },
        { body: '2', observed: { invoices: [1, 3] } },
        { status: 500, error: expect.stringContaining('findOne() needs an object') },
        { status: 500, error: expect.stringContaining('no column customer') },
      ],
    });
  });

  it('runs SQL with values by position or by name, and records the statements', async () => {
    const outcome = await runServer({ ...engines, sqlite: await initSqlJs() }, {
      files: {
        'routes.js': `import { app } from './app.js';
import { db } from './db.js';
app.get('/find', (req, res) => res.json(db.prepare('SELECT id FROM t WHERE name = ?').all(req.query.name)));
app.get('/named', (req, res) => res.json(db.prepare('SELECT id FROM t WHERE name = :name').get({ name: req.query.name })));
app.post('/add', (req, res) => res.json(db.prepare('INSERT INTO t (name) VALUES (?)').run(req.body.name)));
app.get('/script', (req, res) => { db.exec("BEGIN; DELETE FROM t; ROLLBACK"); res.json(db.prepare('SELECT COUNT(*) AS n FROM t').get().n); });
app.get('/broken', (req, res) => res.json(db.prepare('SELEC 1').all()));`,
      },
      entry: 'routes.js',
      database: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO t (name) VALUES ('a b'), ('c');",
      requests: [
        { method: 'GET', path: '/find?name=a%20b', cookies: {} },
        { method: 'GET', path: '/named?name=c', cookies: {} },
        { method: 'POST', path: '/add', cookies: {}, body: { name: 'd' } },
        { method: 'GET', path: '/script', cookies: {} },
        { method: 'GET', path: '/broken', cookies: {} },
      ],
    });
    expect(outcome).toMatchObject({
      ok: true,
      answers: [
        { body: '[{"id":1}]', sql: [{ sql: 'SELECT id FROM t WHERE name = ?', values: ['a b'], rows: 1, error: null }] },
        { body: '{"id":2}', sql: [{ values: { name: 'c' } }] },
        { body: '{"changes":1,"lastInsertRowid":3}' },
        { body: '3' },
        { status: 500, error: expect.stringContaining('near "SELEC": syntax error') },
      ],
    });
  });

  it('gives the code no access to the browser or to Node.js', async () => {
    const code = "app.get('/', (req, res) => res.json(['fetch', 'process', 'require', 'localStorage', 'indexedDB', 'WebSocket', 'postMessage', 'document', '__sql'].filter((name) => name in globalThis)));";
    expect(await answers(code)).toMatchObject([{ body: '[]' }]);
  });

  it('reports the state after each request, and an open transaction', async () => {
    const outcome = await runServer({ ...engines, sqlite: await initSqlJs() }, {
      files: {
        'routes.js': `import { app } from './app.js';
import { db } from './db.js';
let started = 0;
started += 1;
const add = db.prepare('INSERT INTO t (id) VALUES (?)');
app.post('/two', (req, res) => { add.run(1); add.run(2); res.json(started); });
app.post('/begin', (req, res) => { db.exec('BEGIN'); res.json(add.run(3).changes); });
app.post('/end', (req, res) => { db.exec('ROLLBACK'); res.json(started); });
app.post('/both', (req, res) => {
  try { db.transaction(() => { db.exec('INSERT INTO t VALUES (4)'); add.run(req.body.id); })(); } catch { console.log('caught'); }
  finally { res.json('done'); }
});`,
      },
      entry: 'routes.js',
      database: 'CREATE TABLE t (id INTEGER PRIMARY KEY);',
      inspect: { rows: 'SELECT id FROM t' },
      requests: [
        { path: '/two', powerCut: true },
        { path: '/begin' },
        { path: '/two', powerCut: true },
        { path: '/end' },
        { path: '/both', body: { id: 5 }, powerCut: true },
        { path: '/both', body: { id: 1 } },
        { path: '/both', body: { id: 5 } },
      ].map((request) => ({ method: 'POST', cookies: {}, ...request })),
    });
    if (!outcome.ok) throw new Error(outcome.error);
    expect(outcome.answers.map(({ status, body, logs, powerCut, openTransaction, state }) => [status, body, logs, powerCut, openTransaction, state!.rows!.map(({ id }) => id)])).toEqual([
      [null, null, [], true, false, [1]],
      [200, '1', [], undefined, true, [1, 3]],
      // The first statement fails, so nothing changes and the power stays on.
      [500, '{"error":"Internal server error"}', [], false, true, [1, 3]],
      [200, '1', [], undefined, false, [1]],
      [null, null, [], true, false, [1]],
      [200, '"done"', ['caught'], undefined, false, [1]],
      [200, '"done"', [], undefined, false, [1, 4, 5]],
    ]);
    expect(outcome.answers[6]!.sql.map(({ sql, changes }) => [sql, changes])).toEqual([['BEGIN', 0], ['INSERT INTO t VALUES (4)', 1], ['INSERT INTO t (id) VALUES (?)', 1], ['COMMIT', 0]]);
  });
});
