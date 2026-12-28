import { START_JS } from './data';

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS
  .replace('// Saves', "const ALLOWED = ['name', 'phone', 'city'];\n\n// Saves")
  .replace('  const fields = Object.keys(req.body);', '  const fields = Object.keys(req.body)\n    .filter((field) => ALLOWED.includes(field));');

/** Removes the forbidden fields by name. Another spelling of the same column still works. */
export const REMOVES_KNOWN = START_JS
  .replace('  const fields = Object.keys(req.body);', '  const { id, role, credit, company_id, ...body } = req.body;\n  const fields = Object.keys(body);')
  .replace('req.body[field]', 'body[field]');
