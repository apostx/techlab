import { START_JS } from './data';

const withCheck = (condition: string) => START_JS
  .replace('path.join(FOLDER, req.query.file)', 'path.resolve(FOLDER, req.query.file)')
  .replace('  if (!fs', `  if (!file.startsWith(${condition})) {\n    return res.sendStatus(404);\n  }\n  if (!fs`);

/** Used by the unit tests and the browser tests. */
export const FIXED = withCheck('FOLDER + path.sep');

/** Forgets the slash after the name of the folder. */
export const WITHOUT_SLASH = withCheck('FOLDER');
