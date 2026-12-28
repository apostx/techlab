import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import path from './path';

const PATHS = ['', '.', '..', '/', 'a', 'a/', '/a', 'a/b.txt', './a//b/../c.d.e', '../a', 'a/../..', '/../a', '/a/b/../../..', '....//x', 'a/./b/', '/srv/app/documents', '/srv/app/documents/x', '.env', 'a/.env', '..x', '//a', 'a//', 'x..y/z'];

describe('the model of node:path', () => {
  it.each(['normalize', 'dirname', 'basename', 'extname', 'isAbsolute'] as const)('%s gives the same results as Node.js', (name) => {
    for (const text of PATHS) expect(path[name](text), JSON.stringify(text)).toBe(posix[name](text));
  });

  it.each(['join', 'relative', 'resolve'] as const)('%s gives the same results as Node.js', (name) => {
    // Without an absolute path at the start, the result would depend on the folder in which the tests run.
    for (const a of PATHS) for (const b of PATHS) {
      const args = name === 'relative' ? [`/${a}`, `/${b}`] as const : name === 'resolve' ? [`/q/${a}`, b] as const : [a, b] as const;
      expect(path[name](...args), JSON.stringify(args)).toBe(posix[name](...args));
    }
  });
});
