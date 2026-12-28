/** A small model of node:fs. The files of the server are a list of texts. */
import { files } from './disk.js';
import { resolve } from './node:path';
import { note } from './recorder.js';

const folders = new Set(['/']);
for (const path of Object.keys(files)) {
  const parts = path.split('/').slice(1, -1);
  parts.forEach((_, i) => folders.add(`/${parts.slice(0, i + 1).join('/')}`));
}

function fail(code, text, action, path) {
  const error = new Error(`${code}: ${text}, ${action} '${path}'`);
  throw Object.assign(error, { code, path });
}

/** Follows the path like Linux: each folder before ".." must exist. */
function find(path, action) {
  if (typeof path !== 'string') throw new TypeError('The "path" argument must be of type string');
  let place = path.startsWith('/') ? '/' : resolve();
  const parts = path.split('/').filter((part) => part !== '' && part !== '.');
  for (const [i, part] of parts.entries()) {
    place = part === '..' ? place.replace(/\/[^/]*$/, '') || '/' : `${place === '/' ? '' : place}/${part}`;
    if (folders.has(place)) continue;
    if (place in files && i === parts.length - 1) break;
    fail(place in files ? 'ENOTDIR' : 'ENOENT', place in files ? 'not a directory' : 'no such file or directory', action, path);
  }
  return place;
}

export function existsSync(path) {
  try {
    find(path, 'access');
    return true;
  } catch {
    return false;
  }
}

export function readFileSync(path) {
  const place = find(path, 'open');
  if (folders.has(place)) fail('EISDIR', 'illegal operation on a directory', 'read', path);
  note(place);
  return files[place];
}

export function statSync(path, { throwIfNoEntry = true } = {}) {
  if (!throwIfNoEntry && !existsSync(path)) return undefined;
  const place = find(path, 'stat');
  return { isFile: () => !folders.has(place), isDirectory: () => folders.has(place), size: files[place]?.length ?? 0 };
}

/** There are no links to other files on this disk. */
export const realpathSync = (path) => find(path, 'lstat');

export function readdirSync(path) {
  const place = find(path, 'scandir');
  const start = place === '/' ? '/' : `${place}/`;
  return [...new Set([...Object.keys(files), ...folders].filter((other) => other.startsWith(start) && other !== place).map((other) => other.slice(start.length).split('/')[0]))].filter(Boolean).sort();
}

const later = (work) => async (...args) => work(...args);
export const promises = { readFile: later(readFileSync), stat: later(statSync), realpath: later(realpathSync), readdir: later(readdirSync) };

export default { existsSync, readFileSync, statSync, realpathSync, readdirSync, promises };
