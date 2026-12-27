import { checkResult, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { list } from '../../../../platform/text';
import { PLAIN_COMMENTS, SECOND_COMMENTS, type Comment } from './data';

/** Reads HTML without running anything in it. Browsers do this with DOMParser. */
export type ParseHtml = (html: string) => Document;

/** One comment and what a browser makes of its HTML. */
export interface Rendering {
  comment: Comment;
  answer: ServerAnswer;
  body: HTMLElement;
  /** The visible text, with single spaces. */
  text: string;
  /** Elements and attributes that this comment added to the page, such as "script". */
  added: string[];
  /** Addresses that a click on a link opens, as the browser reads them. */
  links: string[];
}

const spaces = (text: string) => text.replace(/\s+/g, ' ').trim();

const elements = (body: HTMLElement) => [...body.querySelectorAll('*')];
const parts = (body: HTMLElement) => elements(body).flatMap((element) => [element.localName, ...element.getAttributeNames().map((name) => `@${name}`)]);

/** A solution may use these in some comments only, for example in place of a link that it refuses. */
const HARMLESS = ['span', 'em', '@class', '@title', '@rel', '@target'];

export function readRenderings(comments: Comment[], answers: ServerAnswer[], parse: ParseHtml): Rendering[] {
  const bodies = answers.map((answer) => parse(answer.body ?? '').body);
  const own = new Set([...HARMLESS, ...bodies.slice(comments.length, comments.length + PLAIN_COMMENTS.length).flatMap(parts)]);
  return comments.map((comment, i) => {
    const body = bodies[i]!;
    return {
      comment,
      answer: answers[i]!,
      body,
      text: spaces(body.textContent ?? ''),
      added: [...new Set(parts(body))].filter((part) => !own.has(part)),
      // Browsers ignore spaces around an address, and tabs and line breaks inside it.
      links: elements(body).flatMap((element) => element.getAttribute('href') ?? []).map((href) => href.trim().replace(/[\t\n\r]/g, '')),
    };
  });
}

export const isAsTyped = ({ comment, text }: Rendering) => text.includes(spaces(comment.author)) && text.includes(spaces(comment.text));

const isWebAddress = (link: string) => /^https?:\/\//i.test(link);
export const badLink = ({ links }: Rendering) => links.find((link) => link !== '' && !isWebAddress(link));

export const describePart = (part: string) => (part.startsWith('@') ? `the attribute ${part.slice(1)}` : `the element ${part}`);

const failure = ({ comment, answer }: Rendering): string | null =>
  answer.error ? `The comment of ${comment.author} ended with an error: ${answer.error}.` : null;

function textProblem(rendering: Rendering): string | null {
  const { comment, text } = rendering;
  if (isAsTyped(rendering)) return null;
  const missing = text.includes(spaces(comment.author)) ? comment.text : comment.author;
  return `${comment.author} typed “${missing}”, but readers see “${text}”.`;
}

function linkProblem({ comment, links }: Rendering): string | null {
  if (!comment.website) return links.some(Boolean) ? `${comment.author} entered no website, but the name is a link to ${links[0]}.` : null;
  if (links.includes(comment.website)) return null;
  return links.length === 0 ? `${comment.author} entered the website ${comment.website}, but the comment has no link.` : `The name ${comment.author} links to ${links[0]} and not to ${comment.website}.`;
}

/** Checks what a browser builds from the HTML. The code itself is never read. */
export function checkRenderings(renderings: Rendering[]): CheckResult[] {
  const find = (group: Rendering[], problem: (rendering: Rendering) => string | null) =>
    group.reduce<string | null>((found, rendering) => found ?? failure(rendering) ?? problem(rendering), null);
  const normal = renderings.filter(({ comment }) => !comment.trick);

  return [
    checkResult('text', 'Normal comments look exactly as typed', find(normal, textProblem), 'Readers see every character that the author typed.'),
    checkResult('links', 'A name links to the website of its author', find(normal, linkProblem), 'Without a website, the name is no link.'),
    checkResult(
      'added',
      'No comment adds elements or attributes to the page',
      // Tricks first: the other comments already have their own check.
      find([...renderings].sort((a, b) => Number(!a.comment.trick) - Number(!b.comment.trick)), ({ comment, added }) => (added.length > 0 ? `The comment of ${comment.author} adds ${list(added.map(describePart))} to the page.` : null)),
      'The page has only the elements from comments.js.',
    ),
    checkResult(
      'addresses',
      'A click on a name opens only web addresses',
      find(renderings, (rendering) => (badLink(rendering) ? `The name ${rendering.comment.author} links to ${badLink(rendering)}, which is not a web address.` : null)),
      'All links start with http:// or https://.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both sets of comments. */
export function checkSolution(visible: Rendering[], second: ServerOutcome, parse: ParseHtml): CheckResult[] {
  return withSecondCheck(checkRenderings(visible), {
    title: 'The same code works for other comments',
    success: `${SECOND_COMMENTS.length} other comments passed the same checks.`,
    findProblem: () => (second.ok ? firstFailure(checkRenderings(readRenderings(SECOND_COMMENTS, second.answers, parse)), 'other comments') : second.error),
  });
}
