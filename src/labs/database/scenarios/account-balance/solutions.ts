import { START_JS } from './data';

const WORK = `  take.run(amount, sender);
  give.run(amount, receiver);
  note.run(sender, receiver, amount);
`;

/** The transaction stays open after an error, so the next transfers fail as well. */
export const NO_ROLLBACK = START_JS.replace(WORK, `  db.exec('BEGIN');\n${WORK}  db.exec('COMMIT');\n`);

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS.replace(
  WORK,
  `  db.exec('BEGIN');
  try {
${WORK.replace(/^/gm, '  ').trimEnd()}
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
`,
);
