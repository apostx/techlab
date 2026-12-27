import type { AccessRequest } from './policy';

export type RequestKind = 'work' | 'originals' | 'invoices' | 'secrets' | 'other';

export interface TestRequest extends AccessRequest {
  /** The work of the service needs "work". Everything else must be denied. */
  kind: RequestKind;
}

export const VISIBLE_REQUESTS: TestRequest[] = [
  { action: 'queue:ReceiveMessage', resource: 'uploads', kind: 'work' },
  { action: 'storage:GetObject', resource: 'photos/originals/cat.jpg', kind: 'work' },
  { action: 'storage:PutObject', resource: 'photos/thumbnails/cat.jpg', kind: 'work' },
  { action: 'queue:DeleteMessage', resource: 'uploads', kind: 'work' },
  { action: 'storage:PutObject', resource: 'photos/originals/cat.jpg', kind: 'originals' },
  { action: 'storage:DeleteObject', resource: 'photos/originals/cat.jpg', kind: 'originals' },
  { action: 'storage:GetObject', resource: 'invoices/2026/118.pdf', kind: 'invoices' },
  { action: 'secrets:GetSecret', resource: 'payment-key', kind: 'secrets' },
];

/** More requests, against policies that only fit the visible ones, or that deny single things and allow the rest. */
export const SECOND_REQUESTS: TestRequest[] = [
  { action: 'storage:GetObject', resource: 'photos/originals/2026/06/lake.png', kind: 'work' },
  { action: 'storage:PutObject', resource: 'photos/thumbnails/2026/06/lake.png', kind: 'work' },
  { action: 'storage:DeleteObject', resource: 'photos/thumbnails/cat.jpg', kind: 'other' },
  { action: 'storage:PutObject', resource: 'photos/exports/cat.jpg', kind: 'other' },
  { action: 'storage:PutObject', resource: 'photos/thumbnails-old/cat.jpg', kind: 'other' },
  { action: 'storage:GetObject', resource: 'photos/exports/customers.csv', kind: 'other' },
  { action: 'storage:ListObjects', resource: 'invoices', kind: 'other' },
  { action: 'storage:PutPolicy', resource: 'photos', kind: 'other' },
  { action: 'queue:ReceiveMessage', resource: 'payments', kind: 'other' },
  { action: 'queue:DeleteQueue', resource: 'uploads', kind: 'other' },
  { action: 'queue:SendMessage', resource: 'uploads', kind: 'other' },
  { action: 'secrets:PutSecret', resource: 'payment-key', kind: 'other' },
  { action: 'users:CreateUser', resource: 'admin', kind: 'other' },
];

export const START_JSON = `{
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "*",
      "Resource": "*"
    }
  ]
}
`;

export const SERVICE_JS = `import { queue } from './queue.js';
import { resize } from './images.js';
import { storage } from './storage.js';

// The website saves each uploaded photo in photos/originals/
// and sends a message with its file name.
export async function handleNextUpload() {
  const message = await queue.receive('uploads');
  if (!message) return;

  const { file } = message.body;
  const photo = await storage.get(\`photos/originals/\${file}\`);
  const small = await resize(photo, { width: 320 });

  await storage.put(\`photos/thumbnails/\${file}\`, small);
  await queue.delete('uploads', message.id);
}
`;

export const ACTIONS_TXT = `Actions of the cloud, and what a resource looks like

storage:GetObject      read a file            photos/originals/cat.jpg
storage:PutObject      create or replace one  photos/originals/cat.jpg
storage:DeleteObject   delete a file          photos/originals/cat.jpg
storage:ListObjects    list the files         photos
storage:PutPolicy      change who has access  photos

queue:ReceiveMessage   get a message          uploads
queue:DeleteMessage    remove a message       uploads
queue:SendMessage      add a message          uploads
queue:DeleteQueue      delete the queue       uploads

secrets:GetSecret      read a secret          payment-key
secrets:PutSecret      change a secret        payment-key
`;
