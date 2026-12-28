import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { FOLDER, SECOND_DATA, type DataSet } from './data';
import { resolve } from './path';

/** One request for a file. */
export interface Step {
  number: number;
  /** The parameter as the visitor sent it. */
  file: string;
  /** What the operating system makes of folder and parameter together. */
  place: string;
  kind: 'public' | 'missing' | 'outside' | 'neighbour';
  /** The text of the public file. */
  expected: string | null;
  answer: ServerAnswer;
  /** The files that the server opened. */
  opened: string[];
  /** A file outside the folder whose text is in the answer. */
  leaked: string | null;
}

export function readSteps({ files, downloads }: DataSet, answers: ServerAnswer[]): Step[] {
  const isPublic = (path: string) => path.startsWith(`${FOLDER}/`);
  return downloads.map((file, i) => {
    const answer = answers[i]!;
    const place = resolve(FOLDER, `./${file}`);
    // These would only be dangerous after another change of the text, so nothing leaks at the start.
    const isTrick = /^(\/|\.{3})/.test(file);
    const kind = !isPublic(place) ? (place.startsWith(FOLDER) ? 'neighbour' : 'outside') : place in files ? 'public' : isTrick ? 'outside' : 'missing';
    const leaked = Object.keys(files).find((path) => !isPublic(path) && answer.body?.includes(files[path]!)) ?? null;
    return { number: i + 1, file, place, kind, expected: kind === 'public' ? files[place]! : null, answer, opened: answer.notes as string[], leaked };
  });
}

const describeStatus = ({ status, error }: ServerAnswer) => (status === null ? 'no answer' : `status ${status}${error ? ` (${error.replace(/^Error: /, '')})` : ''}`);
const isRefused = ({ status }: ServerAnswer) => status !== null && status >= 400 && status < 500;

const findLeak = ({ number, file, answer, leaked }: Step) => {
  if (leaked) return `Request ${number} for ${file} received ${leaked}.`;
  return isRefused(answer) ? null : `Request ${number} for ${file} must get an error status such as 404, but it got ${describeStatus(answer)}.`;
};

/** Looks at the texts that leave the server. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  const ofKind = (kind: Step['kind']) => steps.filter((step) => step.kind === kind);
  return [
    checkResult(
      'public',
      'All public documents can be downloaded',
      findFirst(ofKind('public'), ({ number, file, answer, expected }) => (answer.status === 200 && answer.body === expected ? null : `Request ${number} for ${file} got ${answer.status === 200 ? 'another text' : describeStatus(answer)}.`)),
      'Documents in all folders below still work.',
    ),
    checkResult('missing', 'A document that does not exist gets status 404', findFirst(ofKind('missing'), ({ number, file, answer }) => (answer.status === 404 ? null : `Request ${number} for ${file} got ${describeStatus(answer)}.`)), 'The visitor learns that there is no such document.'),
    checkResult('outside', 'Files outside the folder stay on the server', findFirst(ofKind('outside'), findLeak), 'Keys and system files never leave the server.'),
    checkResult('neighbour', 'A folder with a similar name is also outside', findFirst(ofKind('neighbour'), findLeak), 'The drafts are not public.'),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works for other files',
    success: 'Other ways out of the folder do not work either.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'other files') : second.error),
  });
}
