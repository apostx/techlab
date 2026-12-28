/** A small file for the modeled server that finds out who sent a request. The learner can read it, but not change it. */
export const authSource = (sessions: Record<string, number>, note = '') => `// Finds out which user sent a request.${note && `\n${note}`}
const sessions = new Map([
${Object.entries(sessions).map(([key, id]) => `  ['${key}', ${id}],`).join('\n')}
]);

export function requireUser(req, res, next) {
  const id = sessions.get(req.cookies.session);
  if (!id) return res.sendStatus(401);
  req.user = { id };
  next();
}
`;
