/** Rotates the key of the shop, but leaves the key that the stranger created. */
export const FORGETS_KEY = `import { provider, repo, server } from './tools.js';

const key = provider.createKey('shop-new');
server.setVariable('PAYMENT_KEY', key.secret);
server.restart();

provider.revokeKey('key-1');
repo.commit('Remove the payment key', { currency: 'EUR' });
`;

/** Used by the unit tests and the browser tests. */
export const FIXED = FORGETS_KEY.replace("provider.revokeKey('key-1');\n", "provider.revokeKey('key-1');\nprovider.revokeKey('key-3');\n");
