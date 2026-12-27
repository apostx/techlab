// Holds the state of the provider, the server and the repository, and records it after every step.
// No scenario file shows this module. The learner sees tools.js.

const keys = [
  { id: 'key-1', name: 'shop', secret: 'demo-secret-7Qm2', active: true },
  { id: 'key-2', name: 'accounting', secret: 'demo-secret-c9Wd', active: true },
  { id: 'key-3', name: 'shop-2', secret: 'demo-secret-Xe41', active: true },
];
const commits = [{ message: 'Start', config: { currency: 'EUR', paymentKey: keys[0].secret } }];
const variables = {};
let running = keys[0].secret;

export const steps = [];

const findActive = (secret) => keys.find((key) => key.active && key.secret === secret);

function snapshot(label) {
  const latest = commits.at(-1).config;
  // Everyone who has copied the repository knows every version of the file. The stranger also created key-3.
  const known = keys.filter((key) => key.id === 'key-3' || commits.some(({ config }) => JSON.stringify(config).includes(key.secret)));
  steps.push({
    label,
    keys: keys.map(({ id, name, active }) => ({ id, name, active })),
    serverKey: keys.find((key) => key.secret === running)?.id ?? null,
    config: JSON.stringify(latest),
    configKeys: keys.filter((key) => JSON.stringify(latest).includes(key.secret)).map((key) => key.id),
    customersPay: Boolean(findActive(running)),
    strangerKeys: known.filter((key) => key.active).map((key) => key.id),
    accountingWorks: keys[1].active,
  });
}

snapshot('before the plan');

function restart() {
  running = variables.PAYMENT_KEY ?? commits.at(-1).config.paymentKey ?? null;
}

const text = (value, name) => {
  if (typeof value !== 'string' || value === '') throw new TypeError(`${name} must be a text`);
  return value;
};

export const actions = {
  listKeys: () => keys.map(({ id, name, active }) => ({ id, name, active })),
  createKey(name) {
    const number = keys.length + 1;
    const key = { id: `key-${number}`, name: text(name, 'The name of a key'), secret: `demo-secret-new${number}`, active: true };
    keys.push(key);
    snapshot(`create ${key.id} "${name}"`);
    return { id: key.id, secret: key.secret };
  },
  revokeKey(id) {
    const key = keys.find((candidate) => candidate.id === id);
    if (!key) throw new Error(`There is no key with the id ${JSON.stringify(id)}`);
    key.active = false;
    snapshot(`revoke ${id}`);
  },
  setVariable(name, value) {
    variables[text(name, 'The name of a variable')] = text(value, 'The value of a variable');
    snapshot(`set ${name}`);
  },
  restart() {
    restart();
    snapshot('restart the server');
  },
  commit(message, config) {
    if (typeof config !== 'object' || config === null) throw new TypeError('commit() needs the new content of config.json as an object');
    commits.push({ message: text(message, 'The message of a commit'), config: { ...config } });
    // Every commit on the main branch is deployed at once.
    restart();
    snapshot('commit config.json');
  },
};
