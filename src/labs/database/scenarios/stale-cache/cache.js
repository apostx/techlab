/** A small model of a cache server such as Redis. It stores texts, and each entry can have an end. */
import { note } from './recorder.js';

const entries = new Map();

function find(key) {
  const entry = entries.get(key);
  if (entry && entry.end <= Date.now()) entries.delete(key);
  return entries.get(key);
}

const check = (key) => {
  if (typeof key !== 'string' || key === '') throw new TypeError('The cache needs a key as text');
};

export const cache = {
  async get(key) {
    check(key);
    const entry = find(key);
    note(`get ${key} → ${entry ? 'found' : 'nothing'}`);
    return entry ? JSON.parse(entry.text) : null;
  },
  async set(key, value, seconds) {
    check(key);
    note(`set ${key}${seconds === undefined ? '' : ` for ${seconds} seconds`}`);
    entries.set(key, { text: JSON.stringify(value) ?? 'null', end: seconds === undefined ? Infinity : Date.now() + seconds * 1000 });
  },
  async delete(...keys) {
    for (const key of keys.flat()) {
      check(key);
      note(`delete ${key} → ${find(key) ? 'done' : 'was not there'}`);
      entries.delete(key);
    }
  },
};
