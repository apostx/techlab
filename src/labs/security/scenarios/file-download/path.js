/** The functions of node:path that work with text, for Linux. The tests compare them with the original. */
export const sep = '/';
export const delimiter = ':';

const check = (path, name = 'path') => {
  if (typeof path !== 'string') throw new TypeError(`The "${name}" argument must be of type string. Received ${path === null || path === undefined ? path : `type ${typeof path}`}`);
};

/** Removes "." and "..". Without a starting slash, ".." at the start stays. */
function simplify(path, isAbsolute) {
  const parts = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part !== '..') parts.push(part);
    else if (parts.length > 0 && parts.at(-1) !== '..') parts.pop();
    else if (!isAbsolute) parts.push('..');
  }
  return parts.join('/');
}

export const isAbsolute = (path) => {
  check(path);
  return path.startsWith('/');
};

export function normalize(path) {
  check(path);
  if (path === '') return '.';
  const absolute = path.startsWith('/');
  let result = simplify(path, absolute);
  if (result === '' && !absolute) result = '.';
  if (result !== '' && path.endsWith('/')) result += '/';
  return absolute ? `/${result}` : result;
}

export function join(...paths) {
  paths.forEach((path) => check(path));
  const joined = paths.filter(Boolean).join('/');
  return joined === '' ? '.' : normalize(joined);
}

/** The server was started in this folder. */
const CWD = '/srv/app';

export function resolve(...paths) {
  paths.forEach((path, i) => check(path, `paths[${i}]`));
  let result = '';
  for (const path of [CWD, ...paths]) result = path.startsWith('/') ? path : `${result}/${path}`;
  return `/${simplify(result, true)}`;
}

export function relative(from, to) {
  check(from, 'from');
  check(to, 'to');
  const [a, b] = [resolve(from), resolve(to)].map((path) => path.split('/').filter(Boolean));
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/');
}

export function dirname(path) {
  check(path);
  const end = path.replace(/(?<=.)\/+$/, '');
  // Node.js keeps two slashes at the start.
  if (/^\/\/[^/]+$/.test(end)) return '//';
  const slash = end.lastIndexOf('/');
  if (slash < 0) return '.';
  return end.slice(0, slash) || '/';
}

export function basename(path, suffix = '') {
  check(path);
  const name = path.replace(/\/+$/, '').split('/').at(-1);
  return suffix && name !== suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
}

export function extname(path) {
  const name = basename(path);
  const dot = name.lastIndexOf('.');
  return dot <= 0 || name === '..' ? '' : name.slice(dot);
}

const path = { sep, delimiter, isAbsolute, normalize, join, resolve, relative, dirname, basename, extname };
path.posix = path;
export const posix = path;
export default path;
