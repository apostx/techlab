const write = (...statements: [action: string | string[], resource: string][]) =>
  `${JSON.stringify({ Statement: statements.map(([Action, Resource]) => ({ Effect: 'Allow', Action, Resource })) }, null, 2)}\n`;

const QUEUE: [string[], string] = [['queue:ReceiveMessage', 'queue:DeleteMessage'], 'uploads'];

/** Used by the unit tests and the browser tests. */
export const FIXED = write(QUEUE, ['storage:GetObject', 'photos/originals/*'], ['storage:PutObject', 'photos/thumbnails/*']);

/** Limits the actions, but not the folder in which they are allowed. */
export const WHOLE_BUCKET = write(QUEUE, [['storage:GetObject', 'storage:PutObject'], 'photos/*']);
