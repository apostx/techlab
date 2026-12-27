import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readRenderings } from './checks';
import { SECOND_COMMENTS, serverJob, START_JS, VISIBLE_COMMENTS } from './data';
import { ENCODES_ONLY, FIXED } from './solutions';

// Scripts do not run in jsdom unless a test asks for it.
const parse = (html: string) => new JSDOM(html).window.document;

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_COMMENTS), serverJob(code, SECOND_COMMENTS)]);
  if (!visible!.ok) throw new Error(visible!.error);
  return summarize(checkSolution(readRenderings(VISIBLE_COMMENTS, visible!.answers, parse), second!, parse));
}

const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('fails for the reasons in the situation', async () => {
    const { statuses, detail } = await run(START_JS);
    expect(statuses).toEqual(['fail', 'pass', 'fail', 'fail', 'waiting']);
    expect(detail('text')).toBe('Milo typed “You can replace <milk> with oat drink”, but readers see “Milo You can replace with oat drink”.');
    expect(detail('added')).toBe('The comment of Kim adds the element script to the page.');
    expect(detail('addresses')).toBe('The name Vic links to javascript:alert(1), which is not a web address.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['encoding and a rule for addresses', FIXED],
    ['a refused address as normal text', FIXED.replace(': encode(author);', ': `<span title="Without a link">${encode(author)}</span>`;')],
    ['a map of characters, and apostrophes around the address', FIXED
      .replace(/const encode[^]*?;\n\n/, `const CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#x22;', "'": '&#x27;' };\nconst encode = (value) => value.replace(/[&<>"']/g, (character) => CODES[character]);\n\n`)
      .replace('href="${encode(website)}"', "href='${encode(website)}' rel='nofollow'")],
    ['other elements', FIXED.replace('<h3>${name}</h3>', '<header><b>${name}</b></header>')],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices that encoding does not stop a javascript address', async () => {
    const { statuses } = await run(ENCODES_ONLY);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
  });

  it('notices removed script elements, which leave other ways', async () => {
    const { statuses, detail } = await run(START_JS.replace('${text}', "${text.replace(/<script.*?<\\/script>/g, '')}"));
    expect(statuses).toEqual(['fail', 'pass', 'fail', 'fail', 'waiting']);
    expect(detail('added')).toBe('The comment of Nova adds the element img, the attribute src and the attribute onerror to the page.');
  });

  it('notices removed characters', async () => {
    const { detail } = await run(FIXED.replace(".replaceAll('<', '&lt;')", ".replaceAll('<', '')"));
    expect(detail('text')).toContain('readers see “Milo You can replace milk> with oat drink”');
  });

  it('notices a forgotten quotation mark and a forgotten author', async () => {
    expect((await run(FIXED.replace("  .replaceAll('\"', '&quot;')\n", ''))).detail('added')).toBe('The comment of Rae adds the attribute onmouseover to the page.');
    expect((await run(FIXED.replace(': encode(author)', ': author'))).statuses).toEqual(PASS.with(4, 'fail'));
  });

  it('notices double encoding and a missing link', async () => {
    expect((await run(FIXED.replace('const { author, website, text } = comment;', 'const { author, website } = comment; const text = encode(comment.text);'))).detail('text')).toContain('&lt;milk&gt;');
    expect((await run(FIXED.replace('/^https?:\\/\\//i.test(website)', 'false'))).detail('links')).toBe('Ana entered the website https://ana.example, but the comment has no link.');
  });

  it('refuses rules that only fit the visible comments', async () => {
    const blocks = await run(ENCODES_ONLY.replace('const name = website\n', "const name = website && !website.startsWith('javascript:')\n"));
    expect(blocks.statuses).toEqual(PASS.with(4, 'fail'));
    expect(blocks.detail('second')).toContain('which is not a web address');
    const noAmpersand = await run(FIXED.replace("  .replaceAll('&', '&amp;')\n", ''));
    expect(noAmpersand.detail('second')).toContain('Ivy typed “In HTML, write &lt;b&gt; for <b>.”');
  });

  it('reports an error with its line', async () => {
    expect((await run(START_JS.replace('return `', 'return missing + `'))).detail('text')).toMatch(/The comment of Ana ended with an error: ReferenceError: .*\(comments\.js, line 10\)/);
  });
});
