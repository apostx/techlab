import { TraceScenario } from '../../../../platform/components/TraceScenario';
import { js } from '../../../../platform/languages/js';
import { runBoth, runServers } from '../../../../platform/server/client';
import { HttpExchange } from '../../../../platform/server/HttpExchange';
import type { Evaluation } from '../../../../platform/useScenario';
import { checkSolution, readSteps, type Step } from './checks';
import * as content from './content';
import { createRequests, FOLDER, listFiles, SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';

async function evaluate(code: string): Promise<Evaluation<Step[]>> {
  const { answers, second } = await runBoth(runServers, serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA));
  const steps = readSteps(VISIBLE_DATA, answers);
  return { output: steps, checks: checkSolution(steps, second) };
}

const REQUESTS = createRequests(VISIBLE_DATA);
const DOWNLOAD_ROWS = VISIBLE_DATA.downloads.map((file, i) => ({ key: i + 1, cells: [i + 1, file] }));

export default function FileDownload() {
  return (
    <TraceScenario
      id="security/file-download"
      start={START_JS}
      evaluate={evaluate}
      content={content}
      explanationTitle="Only the public folder can be downloaded now. Here is why."
      note="The server is a small model of a Node.js server with Express. It runs in this browser tab. Its disk is a list of eight invented files, and the modules node:path and node:fs are models with the most common functions. Your own files are never read. Millbrook and all documents are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
      solution={{ name: 'download.js', label: 'Server code for downloads', language: js }}
      references={[{ name: 'files.txt', label: 'All files on the server', language: [], content: listFiles(VISIBLE_DATA) }]}
      runLabel="Send requests"
      layout={{ cards: [35, 35, 18], gap: 6 }}
      steps={{ title: 'requests', instruction: 'Select one to trace it', rowLabel: 'Trace request', columns: ['', 'file'], tracks: '2ch minmax(0, 1fr)', rows: DOWNLOAD_ROWS }}
      station={{
        title: 'server',
        note: 'What it reads from the disk',
        empty: 'Select a request. The text from the visitor and the file that the server opens appear here.',
        show: (steps, i) => <Disk step={steps[i]!} />,
      }}
      results={{
        title: 'answers',
        columns: ['status', 'text'],
        tracks: '6ch minmax(0, 1fr)',
        row: (steps, i) => {
          const { answer, leaked, kind, expected } = steps[i]!;
          const isRight = kind === 'public' ? answer.body === expected : !leaked && (answer.status ?? 500) >= 400 && (answer.status ?? 500) < 500;
          return { cells: [answer.status ?? 'none', leaked ? 'secret' : answer.status === 200 ? 'public' : 'none'], notice: !isRight };
        },
      }}
      trace={{ empty: { title: 'No request selected', text: 'Select a request. The map shows which file the server opens for it.' }, describe: (steps, i) => describeTrace(steps[i]!) }}
      inspectors={[{
        title: 'Request and response as text',
        empty: 'Select a request on the map. Its text and the answer appear here.',
        show: (steps, i) => <HttpExchange host="millbrook.example" request={REQUESTS[i]!} answer={steps[i]!.answer} />,
      }]}
    />
  );
}

function Disk({ step: { file, opened } }: { step: Step }) {
  return (
    <>
      <div>
        <h3>Folder</h3>
        <pre>{FOLDER}</pre>
      </div>
      <div>
        <h3>Text from the visitor</h3>
        <pre>{file}</pre>
      </div>
      <div>
        <h3>Opened file</h3>
        <pre>{opened.join('\n') || 'none'}</pre>
      </div>
    </>
  );
}

function describeTrace({ number, opened, leaked, answer }: Step) {
  const title = `Request ${number}`;
  if (leaked) return { title, text: `The server opened ${leaked} and sent its text to the visitor. This file is not in the public folder.` };
  if (answer.status === 200 && opened.length > 0) return { title, text: 'The server opened a public document and sent it to the visitor.' };
  return { title, text: `The visitor received no document. The answer has status ${answer.status ?? 'nothing'}.` };
}
