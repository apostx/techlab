/** Stands for a real password function such as scrypt. It is too fast to protect real passwords. */
import { hmacSha256 } from './hmac.js';
import { note } from './recorder.js';

export function verifyPassword(password, hash) {
  const [salt, expected] = hash.split('.');
  const matches = hmacSha256(salt, String(password)) === expected;
  note(matches ? 'right' : 'wrong');
  return matches;
}
