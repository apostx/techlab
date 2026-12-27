// Reads and checks JSON Web Tokens. The functions work like
// those of the package jsonwebtoken, with fewer options.
import { fromBase64Url, hmacSha256 } from './hmac.js';

function parse(token) {
  const [header, payload, signature = '', ...rest] =
    String(token).split('.');
  try {
    return rest.length > 0 ? null : {
      header: JSON.parse(fromBase64Url(header)),
      payload: JSON.parse(fromBase64Url(payload)),
      signature,
      signed: `${header}.${payload}`,
    };
  } catch {
    return null;
  }
}

// Returns the payload of a token, or null if the text
// is not a token. Does not check the signature.
export function decode(token) {
  return parse(token)?.payload ?? null;
}

// Checks a token and returns its payload. Throws an error
// if the token is not valid.
//
// key:              the key that signed the token
// options.audience: the service that the token must be for
export function verify(token, key, options = {}) {
  if (!key) throw new Error('secret or public key must be provided');
  if (!token) throw new Error('jwt must be provided');

  const parts = parse(token);
  if (!parts) throw new Error('jwt malformed');

  const { header, payload, signature, signed } = parts;
  if (!signature) throw new Error('jwt signature is required');
  if (header.alg !== 'HS256') throw new Error('invalid algorithm');
  if (signature !== hmacSha256(key, signed)) {
    throw new Error('invalid signature');
  }

  // exp is a time in seconds.
  if (payload.exp !== undefined && Date.now() / 1000 >= payload.exp) {
    throw new Error('jwt expired');
  }

  const { audience } = options;
  if (audience && ![payload.aud].flat().includes(audience)) {
    throw new Error(`jwt audience invalid. expected: ${audience}`);
  }

  return payload;
}

export default { decode, verify };
