import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fromBase64Url, hmacSha256, toBase64Url } from './hmac';

const TEXTS = ['', 'a', 'Ferry', 'é € 😀', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'long '.repeat(300)];

describe('hmac.js', () => {
  it('signs like Node.js', () => {
    for (const text of TEXTS) for (const key of ['k', 'long key '.repeat(20)]) expect(hmacSha256(key, text)).toBe(createHmac('sha256', key).update(text).digest('base64url'));
  });

  it('writes and reads Base64url like Node.js', () => {
    for (const text of TEXTS) {
      expect(toBase64Url(text)).toBe(Buffer.from(text).toString('base64url'));
      expect(fromBase64Url(toBase64Url(text))).toBe(text);
    }
  });
});
