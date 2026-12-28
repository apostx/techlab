import { note } from './recorder.js';

/** Notes the mail for the page. Nothing leaves the browser. */
export function sendMail({ to, subject = '', text = '' }) {
  if (typeof to !== 'string' || !to.includes('@')) throw new Error('A mail needs an address');
  note({ mail: { to, subject: String(subject), text: String(text) } });
}
