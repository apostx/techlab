import { START_JS } from './data';

const LOCK_CHECK = `  if (user && user.locked_until > Date.now()) {
    return res.status(429).json({
      error: 'Please try again later',
    });
  }

`;

const COUNT = `    if (user) {
      const attempts = user.failed_attempts + 1;
      const isLast = attempts >= MAX_ATTEMPTS;
      db.prepare(\`
        UPDATE users
        SET failed_attempts = ?, locked_until = ?
        WHERE id = ?
      \`).run(
        isLast ? 0 : attempts,
        isLast ? Date.now() + LOCK_TIME : null,
        user.id,
      );
    }
`;

/** Used by the unit tests and the browser tests. */
export const FIXED = START_JS
  .replace('  if (!user ||', `${LOCK_CHECK}  if (!user ||`)
  .replace('    return res.status(401)', `${COUNT}    return res.status(401)`)
  .replace('  res.json({ name', `  db.prepare(\`
    UPDATE users SET failed_attempts = 0 WHERE id = ?
  \`).run(user.id);
  res.json({ name`);

/** Looks at the lock only after a wrong password, so the right one still works during an attack. */
export const LOCKS_WRONG_ONLY = FIXED
  .replace(LOCK_CHECK, '')
  .replace(COUNT, `${LOCK_CHECK.replace(/^(?=.)/gm, '  ').trimEnd()}\n${COUNT}`);
