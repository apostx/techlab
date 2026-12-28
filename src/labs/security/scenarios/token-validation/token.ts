import { fromBase64Url, hmacSha256 } from '../../hmac';

export interface TokenView {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: 'right' | 'wrong' | 'missing';
}

/** Reads the token of a header for the map. This does not depend on the code of the learner. */
export function readToken(authorization: string | undefined, key: string): TokenView | null {
  const [header, payload, signature] = authorization?.split(' ')[1]?.split('.') ?? [];
  if (!header || !payload) return null;
  return {
    header: JSON.parse(fromBase64Url(header)),
    payload: JSON.parse(fromBase64Url(payload)),
    signature: !signature ? 'missing' : signature === hmacSha256(key, `${header}.${payload}`) ? 'right' : 'wrong',
  };
}
