import { useMemo, useState } from 'react';
import { TraceMap } from '../../../../platform/components/TraceMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import { runServers } from '../../../../platform/server/client';
import { js } from '../../../../platform/languages/js';
import { checkSolution, readExchanges, revealsInvoice, type Exchange } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { dataSource, invoicePath, SECOND_DATA, SECOND_REQUESTS, serverJob, SESSION_JS, sessionCookies, START_JS, VISIBLE_DATA, VISIBLE_REQUESTS, type User } from './data';

const companyName = (id: number | null) => VISIBLE_DATA.customers.find((customer) => customer.id === id)?.name;

const LOOKUP_ROWS = VISIBLE_DATA.invoices.map(({ id, customerId }) => ({ key: id, cells: [id, companyName(customerId)] }));

const DATA_SOURCE = dataSource(VISIBLE_DATA);

async function evaluate(code: string): Promise<Evaluation<Exchange[]>> {
  const [visible, second] = await runServers([serverJob(code, VISIBLE_DATA, VISIBLE_REQUESTS), serverJob(code, SECOND_DATA, SECOND_REQUESTS)]);
  if (!visible!.ok) throw new RunError(visible!.error);
  return { output: readExchanges(VISIBLE_DATA, VISIBLE_REQUESTS, visible!.answers), checks: checkSolution(visible!.answers, second!) };
}

export default function InvoiceAccess() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/invoice-access', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const requestRows = useMemo(() => VISIBLE_REQUESTS.map(({ userId, invoiceId }, i) => {
    const user = VISIBLE_DATA.users.find((candidate) => candidate.id === userId);
    return {
      key: i + 1,
      cells: [user?.name ?? <i>signed out</i>, user ? shortEmployer(user) : <i>unknown</i>, invoiceId],
      // The line leads to the invoice only if the server really read it.
      ref: output?.[i]!.answer.observed.invoices?.includes(invoiceId) ? invoiceId : null,
    };
  }), [output]);

  const responseRows = useMemo(() => (output ?? []).flatMap((exchange, i) => {
    const { status } = exchange.answer;
    if (status === null) return [];
    const sent = revealsInvoice(exchange);
    return [{ key: i + 1, cells: [status, sent ? `invoice of ${exchange.owner}` : 'no invoice'], notice: !sent }];
  }), [output]);

  const exchange = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Customer can see another customer’s invoice"
      situation={situation}
      scenario={scenario}
      map={
        <TraceMap
          key={scenario.restarts}
          source={{ title: 'requests', instruction: 'Select a request to trace it', rowLabel: 'Trace request', columns: ['user', 'works for', 'invoice'], tracks: '10fr 16fr 7fr', rows: requestRows }}
          lookup={{ title: 'invoices', columns: ['id', 'customer'], tracks: '2fr 5fr', rows: LOOKUP_ROWS }}
          output={{
            title: 'responses',
            columns: ['status', 'content'],
            tracks: '1fr 3fr',
            summary: output ? `${responseRows.filter((row) => !row.notice).length} of ${output.length} with an invoice` : '',
            rows: responseRows,
            message: output ? undefined : error ? 'There are no responses yet.' : 'Starting the server…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(exchange)}
        />
      }
      solution={{ name: 'invoices.js', label: 'Server code for invoices', language: js }}
      references={[
        { name: 'session.js', label: 'Server code for sessions', language: js, content: SESSION_JS },
        { name: 'data.js', label: 'Database tables', language: js, content: DATA_SOURCE },
      ]}
      runLabel="Send requests"
      staleMessage="You changed the code. Send the requests again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        <Inspector title="Request and response as text" open>
          {exchange ? (
            <HttpExchange
              host="portal.orrin.example"
              request={{ method: 'GET', path: invoicePath(exchange.invoiceId), cookies: sessionCookies(VISIBLE_DATA, exchange.user?.id ?? null) }}
              answer={exchange.answer}
            />
          ) : (
            <p>Select a request on the map. Its text and the answer of the server appear here.</p>
          )}
        </Inspector>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Each invoice now reaches only the right people. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The server is a small model of a Node.js server with Express. It runs in this browser tab, in a separate JavaScript engine. Your code really runs there, but it cannot reach the network, this page or your saved progress. Orrin Rentals, its customers and all session ids are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

const shortEmployer = (user: User) => companyName(user.customerId) ?? `Orrin ${user.role}`;

function describeTrace(exchange: Exchange | undefined) {
  if (!exchange) return { title: 'No request selected', text: 'Select a request. A line shows which invoice the server reads for it and what it sends back.' };
  const { user, invoiceId, owner, answer } = exchange;
  const sender = !user
    ? 'The request has no session, so the sender is unknown.'
    : `${user.name} is signed in and works ${user.customerId === null ? `in the ${user.role} of Orrin Rentals` : `for ${companyName(user.customerId)}`}.`;
  const read = answer.observed.invoices?.includes(invoiceId) ? `The server read invoice ${invoiceId}, which belongs to ${owner}.` : `The server did not read an invoice with the number ${invoiceId}.`;
  const sent = answer.status === null ? 'It never sent an answer.' : revealsInvoice(exchange) ? `It sent the data of the invoice with status ${answer.status}.` : `It sent status ${answer.status} and no invoice.`;
  return { title: `Request for invoice ${invoiceId}`, text: `${sender} ${read} ${sent}` };
}
