/** A small model of the package pg: a pool whose clients run their SQL in the database of this page. */
import { db } from './db.js';
import { note } from './recorder.js';

export class Pool {
  #max;
  #inUse = 0;
  #waiting = [];

  constructor({ max = 10 } = {}) {
    this.#max = max;
  }

  #report() {
    note({ inUse: this.#inUse, waiting: this.#waiting.length });
  }

  #createClient() {
    let released = false;
    return {
      query: async (sql, values = []) => {
        if (released) throw new Error('Client was closed and is not queryable');
        const names = Object.fromEntries(values.map((value, i) => [`p${i + 1}`, value ?? null]));
        const rows = db.prepare(sql.replace(/\$(\d+)/g, ':p$1')).all(names);
        return { rows, rowCount: rows.length };
      },
      release: () => {
        if (released) throw new Error('Release called on client which has already been released to the pool.');
        released = true;
        const next = this.#waiting.shift();
        if (next) next(this.#createClient());
        else this.#inUse--;
        this.#report();
      },
    };
  }

  connect() {
    return new Promise((resolve) => {
      if (this.#inUse < this.#max) {
        this.#inUse++;
        resolve(this.#createClient());
      } else {
        this.#waiting.push(resolve);
      }
      this.#report();
    });
  }

  async query(sql, values) {
    const client = await this.connect();
    try {
      return await client.query(sql, values);
    } finally {
      client.release();
    }
  }
}
