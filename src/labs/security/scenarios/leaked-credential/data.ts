export const START_JS = `import { provider, repo, server } from './tools.js';

// The plan of your colleague: take the key out of the file.
repo.commit('Remove the payment key', { currency: 'EUR' });
`;

export const PROVIDER_LOG = `# Log of the payment provider
# 203.0.113.24  server of the shop
# 203.0.113.10  office of Fennel
# The provider does not know the other addresses.

date    address        key    action
2 Mar   203.0.113.10   -      create key-1 "shop"
2 Mar   203.0.113.10   -      create key-2 "accounting"
6 June  203.0.113.24   key-1  payment, €24.90
7 June  203.0.113.10   key-2  read list of payments
8 June  198.51.100.77  key-1  read list of customers
8 June  198.51.100.77  key-1  create key-3 "shop-2"
8 June  203.0.113.24   key-1  payment, €31.00
9 June  198.51.100.77  key-3  refund, €480.00
9 June  203.0.113.10   key-2  read list of payments
`;

export const CONFIG_JSON = `{
  "currency": "EUR",
  "paymentKey": "demo-secret-7Qm2"
}
`;

/** Runs the plan of the learner and then answers with all recorded steps. */
export const RUN_JS = `import { app } from './app.js';
import { steps } from './simulation.js';
import './rotate.js';

app.get('/steps', (req, res) => res.json(steps));
`;
