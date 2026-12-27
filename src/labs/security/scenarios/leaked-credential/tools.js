import { actions } from './simulation.js';

// The website of the payment provider.
export const provider = {
  // Returns all keys as { id, name, active }, without the secrets.
  listKeys: actions.listKeys,

  // Creates a key and returns it as { id, secret }.
  // Several keys can be active at the same time.
  createKey: actions.createKey,

  // The provider refuses a revoked key at once and forever.
  revokeKey: actions.revokeKey,
};

// The server of the shop. When it starts, it reads its key:
// process.env.PAYMENT_KEY ?? config.paymentKey
export const server = {
  // Saves a variable on the server. It is not in the repository.
  // The running server does not see it until the next start.
  setVariable: actions.setVariable,

  restart: actions.restart,
};

// The Git repository of the shop.
export const repo = {
  // Saves a new version of config.json. The server then
  // starts again with it. Git keeps all older versions.
  commit: actions.commit,
};
