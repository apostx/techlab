import { useMemo, useState } from 'react';
import { Marked } from '../../../../platform/components/Marked';
import { StationMap } from '../../../../platform/components/StationMap';
import { Inspector, Workbench } from '../../../../platform/components/Workbench';
import { js } from '../../../../platform/languages/js';
import { runServers } from '../../../../platform/server/client';
import { list } from '../../../../platform/text';
import { useScenario, type Evaluation } from '../../../../platform/useScenario';
import { RunError } from '../../../../platform/worker/client';
import { badLink, checkSolution, describePart, isAsTyped, readRenderings, type Rendering } from './checks';
import { Explanation, HINTS, InterviewRecap, situation, TERMS } from './content';
import { dataSource, PAGE_JS, SECOND_COMMENTS, serverJob, START_JS, VISIBLE_COMMENTS } from './data';
import { outline } from './outline';

/** The new document has no window. It runs no scripts and loads nothing. */
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

async function evaluate(code: string): Promise<Evaluation<Rendering[]>> {
  const [visible, second] = await runServers([serverJob(code, VISIBLE_COMMENTS), serverJob(code, SECOND_COMMENTS)]);
  if (!visible!.ok) throw new RunError(visible!.error);
  const renderings = readRenderings(VISIBLE_COMMENTS, visible!.answers, parse);
  return { output: renderings, checks: checkSolution(renderings, second!, parse) };
}

const DATA_SOURCE = dataSource(VISIBLE_COMMENTS);
const COMMENT_ROWS = VISIBLE_COMMENTS.map(({ author, text }, i) => ({ key: i + 1, cells: [author, text] }));

export default function UnsafeComments() {
  const [selected, setSelected] = useState<number | null>(null);
  const scenario = useScenario({ id: 'security/unsafe-comments', start: START_JS, evaluate, onRestart: () => setSelected(null) });
  const { output, error } = scenario;

  const pageRows = useMemo(() => (output ?? []).map((rendering, i) => ({
    key: i + 1,
    cells: rendering.answer.error ? ['error', '–'] : [isAsTyped(rendering) ? 'as typed' : 'changed', describeExtra(rendering) || '–'],
    notice: rendering.answer.error !== null,
  })), [output]);

  const rendering = selected === null ? undefined : output?.[selected - 1];

  return (
    <Workbench
      lab="Cybersecurity Lab"
      title="Unsafe comment rendering"
      situation={situation}
      scenario={scenario}
      map={
        <StationMap
          key={scenario.restarts}
          source={{ title: 'comments', instruction: 'Select one to trace it', rowLabel: 'Trace comment', columns: ['author', 'text'], tracks: '10ch minmax(0, 1fr)', rows: COMMENT_ROWS }}
          station={{
            title: 'html',
            note: 'What the server sends to the browser',
            content: !rendering ? <p>Select a comment. Its HTML appears here.</p>
              : rendering.answer.error ? <p>The server ended with an error: {rendering.answer.error}</p>
              : <Html rendering={rendering} />,
          }}
          output={{
            title: 'browser',
            columns: ['text', 'added'],
            tracks: '9ch minmax(0, 1fr)',
            summary: '',
            rows: pageRows,
            message: output ? undefined : error ? 'There are no comments yet.' : 'Starting the server…',
          }}
          selected={selected}
          onSelect={setSelected}
          trace={describeTrace(rendering)}
        />
      }
      solution={{ name: 'comments.js', label: 'Server code for comments', language: js }}
      references={[
        { name: 'page.js', label: 'Route for comments', language: js, content: PAGE_JS },
        { name: 'data.js', label: 'Saved comments', language: js, content: DATA_SOURCE },
      ]}
      runLabel="Load comments"
      staleMessage="You changed the code. Load the comments again to update the checks."
      olderResultsMessage="The map and the checks still show your last working code."
      inspector={
        <Inspector title="Page structure in the browser" open>
          {rendering ? <pre>{outline(rendering.body)}</pre> : <p>Select a comment on the map. The elements that the browser builds from its HTML appear here.</p>}
        </Inspector>
      }
      terms={TERMS}
      hints={HINTS}
      explanation={{ title: 'A comment is now only text. Here is why.', body: <Explanation />, recap: <InterviewRecap /> }}
      note="The server is a small model of a Node.js server with Express. It runs in this browser tab, and your code really runs there. Your browser then reads the HTML into a separate document in which no script runs and no image loads. So the code in the comments never runs, and the page shows what it would add. Butterbean and all comments are invented. All test data is part of this page, so the checks help you learn. They are not an exam."
    />
  );
}

/** The usual ways to write the special characters. A solution can use any of them. */
const encodings = (value: string) => {
  const encoded = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return [value, encoded, encoded.replaceAll('"', '&quot;').replaceAll("'", '&#39;'), encoded.replaceAll('"', '&#x22;').replaceAll("'", '&#x27;')];
};

function Html({ rendering: { comment, answer } }: { rendering: Rendering }) {
  return <pre><Marked text={(answer.body ?? '').trim()} parts={[comment.author, comment.website, comment.text].flatMap(encodings)} /></pre>;
}

function describeExtra(rendering: Rendering): string {
  const link = badLink(rendering);
  return [...rendering.added.map((part) => part.replace('@', '')), ...(link ? [`link to ${link}`] : [])].join(', ');
}

function describeTrace(rendering: Rendering | undefined) {
  if (!rendering) return { title: 'No comment selected', text: 'Select a comment. The map shows the HTML that the server sends for it, and what the browser makes of it.' };
  const { comment, added, answer } = rendering;
  const title = `Comment of ${comment.author}`;
  if (answer.error) return { title, text: 'The server sent no HTML, because your code ended with an error.' };
  const text = isAsTyped(rendering) ? 'Readers see the name and the text exactly as typed.' : `Readers see only this: “${rendering.text}”.`;
  const extra = added.length > 0 ? ` The browser also found ${list(added.map(describePart))}, which the author typed.` : '';
  const link = badLink(rendering);
  return { title, text: `${text}${extra}${link ? ` A click on the name opens ${link}.` : ''}` };
}
