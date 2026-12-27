import type { Database, SqlJsStatic } from 'sql.js';
import { tryStatement, type SqlReply, type SqlValues } from '../../../platform/server/sql';

/** Returned instead of a reply while another connection holds the write lock. */
export const WAITS = Symbol('waits');

const LOCKED = 'database is locked';

/**
 * One database file with several connections, which works like SQLite in WAL mode with a busy timeout.
 * SQLite runs all statements itself. But sql.js can open a database in memory only once, so this class follows
 * the rules between connections: a transaction works on a copy, which replaces the original with COMMIT.
 */
export class SharedDatabase {
  main: Database;
  /** Goes up with each saved change. */
  version = 0;
  writer: Connection | null = null;

  constructor(private readonly SQL: SqlJsStatic, file: Uint8Array) {
    this.main = new SQL.Database(file);
  }

  copy = () => new this.SQL.Database(this.main.export());
}

interface Transaction {
  /** What the transaction sees. It exists from the first statement on. */
  snapshot: Database | null;
  version: number;
  changed: boolean;
}

export class Connection {
  private transaction: Transaction | null = null;

  constructor(private readonly shared: SharedDatabase) {}

  private get lockedByOther() {
    return this.shared.writer !== null && this.shared.writer !== this;
  }

  /** Runs one statement. It has no effect if it has to wait, so the caller can try again later. */
  execute(sql: string, values: SqlValues | null): SqlReply | typeof WAITS {
    const [first = '', second = ''] = words(sql);
    if (first === 'BEGIN') return this.begin(second);
    if (first === 'COMMIT' || first === 'END') return this.commit();
    if (first === 'ROLLBACK' && second !== 'TO') return this.rollback();
    if (first === 'SAVEPOINT' || first === 'RELEASE' || first === 'ROLLBACK') return { error: 'this small model has no savepoints' };
    return isRead(sql, first) ? this.read(sql, values) : this.write(sql, values, first);
  }

  /** Ends the connection, together with a transaction that is still open. */
  close() {
    if (this.transaction) this.rollback();
  }

  private begin(mode: string) {
    if (this.transaction) return { error: 'cannot start a transaction within a transaction' };
    const locks = mode === 'IMMEDIATE' || mode === 'EXCLUSIVE';
    if (locks && this.lockedByOther) return WAITS;
    this.transaction = { snapshot: null, version: 0, changed: false };
    if (locks) {
      this.shared.writer = this;
      this.snapshot(this.transaction);
    }
    return {};
  }

  private commit(): SqlReply {
    const { transaction, shared } = this;
    if (!transaction) return { error: 'cannot commit - no transaction is active' };
    if (transaction.changed) {
      shared.main.close();
      shared.main = transaction.snapshot!;
      shared.version += 1;
    } else transaction.snapshot?.close();
    this.end();
    return {};
  }

  private rollback(): SqlReply {
    if (!this.transaction) return { error: 'cannot rollback - no transaction is active' };
    this.transaction.snapshot?.close();
    this.end();
    return {};
  }

  private end() {
    this.transaction = null;
    if (this.shared.writer === this) this.shared.writer = null;
  }

  private snapshot(transaction: Transaction): Database {
    if (!transaction.snapshot) {
      transaction.snapshot = this.shared.copy();
      transaction.version = this.shared.version;
    }
    return transaction.snapshot;
  }

  private read(sql: string, values: SqlValues | null): SqlReply {
    return tryStatement(this.transaction ? this.snapshot(this.transaction) : this.shared.main, sql, values);
  }

  private write(sql: string, values: SqlValues | null, command: string): SqlReply | typeof WAITS {
    const { transaction, shared } = this;
    if (transaction?.snapshot && shared.writer !== this && (this.lockedByOther || transaction.version !== shared.version)) {
      // The transaction has read data that is old by now. SQLite does not wait here, because waiting cannot help.
      return { error: LOCKED };
    }
    if (this.lockedByOther) return WAITS;
    if (transaction) shared.writer = this;
    const reply = tryStatement(transaction ? this.snapshot(transaction) : shared.main, sql, values ?? []);
    const changed = !reply.error && (reply.changes !== 0 || !COUNTED.has(command));
    if (changed && transaction) transaction.changed = true;
    if (changed && !transaction) shared.version += 1;
    return reply;
  }
}

/** Commands that report the number of changed rows. */
const COUNTED = new Set(['INSERT', 'UPDATE', 'DELETE', 'REPLACE', 'WITH']);

const words = (sql: string) => sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ').trim().toUpperCase().split(/[^A-Z]+/, 2);

const isRead = (sql: string, first: string) => ['SELECT', 'VALUES', 'EXPLAIN', 'PRAGMA', ''].includes(first) || (first === 'WITH' && !/\b(insert|update|delete|replace)\b/i.test(sql));
