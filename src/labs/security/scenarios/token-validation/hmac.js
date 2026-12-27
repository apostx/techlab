/** HMAC-SHA256 and Base64url without any API of the browser or Node.js, because the engine for the server code has none. */

// The constants of SHA-256 come from the first 64 prime numbers.
const primes = [];
for (let n = 2; primes.length < 64; n++) if (primes.every((prime) => n % prime !== 0)) primes.push(n);
const fraction = (root) => ((root - Math.floor(root)) * 2 ** 32) | 0;
const START = primes.slice(0, 8).map((prime) => fraction(Math.sqrt(prime)));
const K = primes.map((prime) => fraction(Math.cbrt(prime)));

const rotate = (word, bits) => (word >>> bits) | (word << (32 - bits));

function sha256(bytes) {
  const length = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new DataView(new ArrayBuffer(length));
  bytes.forEach((byte, i) => data.setUint8(i, byte));
  data.setUint8(bytes.length, 0x80);
  data.setUint32(length - 4, bytes.length * 8);

  const hash = [...START];
  const w = new Int32Array(64);
  for (let block = 0; block < length; block += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = data.getInt32(block + i * 4);
        continue;
      }
      const [a, b] = [w[i - 15], w[i - 2]];
      w[i] = w[i - 16] + (rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
      const first = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const second = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + first) | 0, c, b, a, (first + second) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((word, i) => (hash[i] = (hash[i] + word) | 0));
  }
  return hash.flatMap((word) => [24, 16, 8, 0].map((shift) => (word >>> shift) & 255));
}

const toBytes = (text) => encodeURIComponent(text).match(/%[0-9A-F]{2}|[^]/g)?.map((part) => (part.length > 1 ? parseInt(part.slice(1), 16) : part.charCodeAt(0))) ?? [];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function bytesToBase64Url(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = bytes.slice(i, i + 3);
    const group = (a << 16) | (b << 8) | c;
    text += [18, 12, 6, 0].slice(0, bytes.length - i + 1).map((shift) => ALPHABET[(group >> shift) & 63]).join('');
  }
  return text;
}

export const toBase64Url = (text) => bytesToBase64Url(toBytes(text));

export function fromBase64Url(text) {
  let bits = '';
  for (const character of text) {
    const value = ALPHABET.indexOf(character);
    if (value < 0) throw new Error('This is not Base64url');
    bits += value.toString(2).padStart(6, '0');
  }
  return decodeURIComponent((bits.match(/.{8}/g) ?? []).map((byte) => '%' + parseInt(byte, 2).toString(16).padStart(2, '0')).join(''));
}

/** Signs a text with a key. The result is Base64url. */
export function hmacSha256(key, text) {
  const long = toBytes(key);
  const block = [...(long.length > 64 ? sha256(long) : long)];
  while (block.length < 64) block.push(0);
  const inner = sha256([...block.map((byte) => byte ^ 0x36), ...toBytes(text)]);
  return bytesToBase64Url(sha256([...block.map((byte) => byte ^ 0x5c), ...inner]));
}
