import { useMemo, useState } from 'react';
import { StationMap } from '../../../../platform/components/StationMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { sqlite } from '../../../../platform/languages/sqlite';
import { runServersWithSqlite } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { SqlCall } from '../../../../platform/server/run';
import { fillIn } from '../../../../platform/sql';
import { plural } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { ResultTable } from '../../components/ResultTable';
import { checkSolution, describeDamage, inEuros, readSteps, total, type Step } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { SCHEMA_SQL, SECOND_DATA, serverJob, START_JS, VISIBLE_DATA } from './data';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const [visible, second] = await runServersWithSqlite([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new RunError(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { output: steps, checks: checkSolution(steps, second!) };
}

const { accounts, transfers } = VISIBLE_DATA;
const TOTAL = total(accounts);
const REQUESTS = serverJob('', VISIBLE_DATA).requests;
const owner = (id: number) => accounts.find((account) => account.id === id)?.owner ?? `account ${id}`;
const TRANSFER_ROWS = transfers.map(({ sender, receiver, amount }, i) => ({ key: i + 1, cells: [i + 1, owner(sender), owner(receiver), inEuros(amount)] }));

export default function AccountBalance() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'database/account-balance', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const rows = useMemo(() => (output ?? []).map(({ number, answer, after }) => ({
    key: number,
    cells: [answer.status ?? 'none', inEuros(total(after))],
    notice: total(after) !== TOTAL,
  })), [output]);

  const step = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Database Lab"
      title="Inconsistent account balance"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'transfers', instruction: 'Select one to trace it', rowLabel: 'Trace transfer', columns: ['', 'from', 'to', 'amount'], tracks: '1ch 5ch minmax(0, 1fr) 7ch', rows: TRANSFER_ROWS }}
          station={{
            title: 'database',
            note: 'Statements with their values filled in',
            content: step ? <Statements step={step} /> : <p>Select a transfer. The statements that the server sent for it appear here.</p>,
          }}
          output={{
            title: 'afterwards',
            columns: ['status', 'all accounts'],
            tracks: '6ch minmax(0, 1fr)',
            summary: '',
            rows,
            message: output ? undefined : error ? 'There are no answers yet.' : 'Starting the server…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(step)}
        />
      }
      solution={{ name: 'transfers.js', label: 'Server code for transfers', language: js }}
      references={[{ name: 'schema.sql', label: 'Table definitions', language: sqlite, content: SCHEMA_SQL }]}
      runLabel="Send transfers"
      staleMessage="You changed the code. Send the transfers again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        <>
          <Inspector title="Accounts before and after" open>
            {step ? <ResultTable result={compareAccounts(step)} /> : <p>Select a transfer on the map. The balances before and after it appear here.</p>}
          </Inspector>
          {step && (
            <Inspector title="Request and response as text">
              <HttpExchange host="api.larkfield.example" request={REQUESTS[step.number - 1]!} answer={step.answer} />
            </Inspector>
          )}
        </>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'Each transfer is now one unit. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The server is a small model of a Node.js server with Express, and the database is SQLite. Both run in this browser tab. The power cut is simulated: the page stops the server after its first change in transfer 5, removes the changes without a COMMIT, as SQLite does, and starts the server again. Larkfield and its customers are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

function Statements({ step: { answer } }: { step: Step }) {
  if (answer.sql.length === 0) return <p>The server sent no statement for this transfer.</p>;
  return (
    <pre>
      {[...answer.sql.map(describeCall), ...(answer.powerCut ? ['⚡ power cut'] : [])].join('\n')}
    </pre>
  );
}

const CHANGES_ROWS = /^\s*(insert|update|delete|replace)\b/i;

function describeCall({ sql, values, changes, error }: SqlCall): string {
  const text = fillIn(sql, values).replace(/\s+/g, ' ').trim();
  if (error) return `${text}\n  → ${error}`;
  return CHANGES_ROWS.test(text) ? `${text}\n  → ${plural(changes, 'row')} changed` : text;
}

function compareAccounts({ before, after }: Step) {
  const amount = (cents: number | undefined) => (cents === undefined ? null : inEuros(cents));
  return {
    columns: ['owner', 'before', 'after', 'maximum'],
    rows: before.map((account, i) => [account.owner, amount(account.balance), amount(after[i]?.balance), account.maximum === null ? 'none' : inEuros(account.maximum)]),
    truncated: false,
  };
}

function describeTrace(step: Step | undefined) {
  if (!step) return { title: 'No transfer selected', text: 'Select a transfer. The map shows its statements, and the sum of all accounts after it.' };
  const { number, transfer, answer, before, after, complete, unchanged } = step;
  const outcome = answer.powerCut ? 'The server lost its power during this transfer.' : answer.status === null ? 'The server never answered.' : `The server answered with status ${answer.status}.`;
  const damage = describeDamage(step);
  const effect = complete ? 'The money moved, and the history shows it.' : unchanged ? 'The database is the same as before.' : `${damage[0]!.toUpperCase()}${damage.slice(1)}.`;
  const open = answer.openTransaction ? ' A transaction is still open.' : '';
  const earlier = total(before) !== TOTAL && total(after) === total(before) ? ' The missing money is from an earlier transfer.' : '';
  return { title: `Transfer ${number}: ${inEuros(transfer.amount)} from ${owner(transfer.sender)} to ${owner(transfer.receiver)}`, text: `${outcome} ${effect}${open}${earlier}` };
}
