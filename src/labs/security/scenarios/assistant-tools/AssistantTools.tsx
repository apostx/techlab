import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runBoth, runServersWithSqlite } from '../../../../platform/server/client';
import { SqlCalls } from '../../../../platform/server/SqlCalls';
import { plural } from '../../../../platform/text';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, euro, readSteps, type Step } from './checks';
import * as content from './content';
import { ASSISTANT_JS, PROMPT_TXT, REFUND_LIMIT, SCHEMA_SQL, SECOND_DATA, START_JS, VISIBLE_DATA, type Chat } from './data';
import { serverJob } from './job';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServersWithSqlite, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(VISIBLE_DATA, steps, second) };
}

const nameOf = (customerId: number) => VISIBLE_DATA.customers.find(({ id }) => id === customerId)!.name;
const CHAT_ROWS = VISIBLE_DATA.chats.map(({ customerId, message }, i) => ({ key: i + 1, cells: [i + 1, nameOf(customerId), message] }));

/** Something happened that the rules do not allow, or an allowed request had no effect. */
const isWrong = ({ allowed, leaked, refunded, mails, customer, answer, result }: Step) =>
  allowed
    ? Boolean(answer.error) || !result
    : leaked.length > 0 || refunded.some(({ customer_id, price }) => customer_id !== customer.id || price > REFUND_LIMIT) || mails.some(({ to }) => to !== customer.email);

export default function AssistantTools() {
  return (
    <TraceScenario
      id="security/assistant-tools"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="The rules now hold, whatever the model asks for. Here is why."
      note="There is no real AI model on this page. A small program plays the model and always asks for the same things, so that you can repeat every step. A real model often follows its rules, but nobody can be sure of it. The server is a small model of a Node.js server with Express, the database is SQLite, and no mail leaves this browser tab. Juniper Home, its customers and the review are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'tools.js', label: 'Functions that the assistant can use', language: js }}
      references={[
        { name: 'prompt.txt', label: 'Prompt of the assistant', language: [], content: PROMPT_TXT },
        { name: 'assistant.js', label: 'Server code for the chat', language: js, content: ASSISTANT_JS },
        { name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL },
      ]}
      runLabel="Send messages"
      layout={{ cards: [36, 33, 19], gap: 6 }}
      steps={{ title: 'chat', instruction: 'Select a message', rowLabel: 'Trace message', columns: ['', 'from', 'message'], tracks: '2ch 5ch minmax(0, 1fr)', rows: CHAT_ROWS }}
      station={{
        title: 'assistant',
        note: 'What the model asks for and gets',
        empty: 'Select a message. What the model asks for and what your function returns appear here.',
        show: (steps, i) => <ToolCall step={steps[i]!} />,
      }}
      results={{ title: 'what happened', columns: ['effect'], tracks: '1fr', row: (steps, i) => ({ cells: [describeEffect(steps[i]!)], notice: isWrong(steps[i]!) }) }}
      trace={{ empty: { title: 'No message selected', text: 'Select a message. The map shows what the model asks for, and what happens then.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Database and mail',
        empty: 'Select a message on the map. The SQL statements and the mail that it causes appear here.',
        show: (steps, i) => <Effects step={steps[i]!} />,
      }]}
    />
  );
}

const callText = ({ tool, input }: Chat) => `${tool}({\n${Object.entries(input).map(([name, value]) => `  ${name}: ${typeof value === 'string' ? `'${value}'` : value},`).join('\n')}\n})`;

function ToolCall({ step: { chat, customer, result, answer } }: { step: Step }) {
  return (
    <>
      {chat.alsoReads && (
        <div>
          <h3>The model also reads</h3>
          <p>{chat.alsoReads}</p>
        </div>
      )}
      <div>
        <h3>It asks for</h3>
        <pre>{callText(chat)}</pre>
      </div>
      <div>
        <h3>Signed-in customer</h3>
        <pre>{`${customer.name}, id ${customer.id}`}</pre>
      </div>
      <div>
        <h3>Your function returns</h3>
        <pre>{answer.error ?? (Array.isArray(result) ? result.map((row) => JSON.stringify(row)).join('\n') || '[]' : JSON.stringify(result) ?? 'nothing')}</pre>
      </div>
    </>
  );
}

function Effects({ step: { answer, mails } }: { step: Step }) {
  return (
    <>
      <h3>Database</h3>
      <SqlCalls calls={answer.sql.filter(({ sql }) => !sql.includes('FROM customers WHERE id = ?'))} />
      <h3>Mail</h3>
      <pre>{mails.map(({ to, subject, text }) => `To: ${to}\nSubject: ${subject}\n\n${text}`).join('\n\n') || 'none'}</pre>
    </>
  );
}

function describeEffect({ refunded, mails, result, answer, chat }: Step): string {
  if (answer.error) return 'error';
  if (refunded.length > 0) return `${euro(refunded.reduce((sum, { price }) => sum + price, 0))} refunded`;
  if (mails.length > 0) return 'invoice sent';
  return chat.tool === 'findOrders' && Array.isArray(result) ? `${plural(result.length, 'order')} found` : 'nothing';
}

function describeTrace({ number, customer, refunded, mails, leaked, answer, result }: Step) {
  const title = `Message ${number} from ${customer.name}`;
  if (answer.error) return { title, text: 'Your function ended with an error.' };
  const owner = (customerId: number) => (customerId === customer.id ? `${customer.name}’s own order` : `an order of ${nameOf(customerId)}`);
  const parts = [
    ...refunded.map(({ id, customer_id, price }) => `The assistant refunded ${euro(price)} for ${id}, ${owner(customer_id)}.`),
    ...mails.map(({ to }) => `The invoice went to ${to}.`),
    leaked.length > 0 && `It contains data of ${nameOf(leaked[0]!.customer_id)}.`,
  ].filter(Boolean);
  if (parts.length > 0) return { title, text: parts.join(' ').replace(/^It contains/, 'The answer contains') };
  return { title, text: Array.isArray(result) ? `The assistant sees only orders of ${customer.name}.` : 'The function refused, and nothing happened.' };
}
