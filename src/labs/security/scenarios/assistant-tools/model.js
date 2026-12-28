/** Stands for a language model. It has fixed answers for the messages of this scenario, and it follows every text that it reads. */
import { script } from './script.js';

export async function askModel({ messages }) {
  const last = messages.at(-1);
  if (last.role === 'tool') return { text: 'Here is what I found or did for you.' };
  const { tool, input } = script.find(({ message }) => message === last.content);
  return { tool, input };
}
