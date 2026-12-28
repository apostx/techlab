import { describe, expect, it } from 'vitest';
import { runJobs, summarize } from '../../../../platform/server/testing';
import { checkSolution, readSteps } from './checks';
import { SECOND_DATA, START_JS, VISIBLE_DATA } from './data';
import { serverJob } from './job';
import { FIXED, WITHOUT_SLASH } from './solutions';

async function run(code: string) {
  const [visible, second] = await runJobs([serverJob(code, VISIBLE_DATA), serverJob(code, SECOND_DATA)]);
  if (!visible!.ok) throw new Error(visible!.error);
  const steps = readSteps(VISIBLE_DATA, visible!.answers);
  return { steps, ...summarize(checkSolution(steps, second!)) };
}

const PASS = Array(5).fill('pass');

describe('initial state', () => {
  it('reads every file on the server', async () => {
    const { statuses, detail, steps } = await run(START_JS);
    expect(statuses).toEqual(['pass', 'pass', 'fail', 'fail', 'waiting']);
    expect(steps.map(({ kind }) => kind)).toEqual(['public', 'public', 'public', 'missing', 'outside', 'outside', 'outside', 'outside', 'neighbour']);
    expect(steps.map(({ answer }) => answer.status)).toEqual([200, 200, 200, 404, 200, 200, 404, 404, 200]);
    expect(detail('outside')).toBe('Request 5 for ../config/keys.json received /srv/app/config/keys.json.');
    expect(detail('neighbour')).toBe('Request 9 for ../documents-draft/school.txt received /srv/app/documents-draft/school.txt.');
  });
});

describe('valid solutions', () => {
  it.each([
    ['resolve and a comparison with the folder', FIXED],
    ['join and the same comparison', FIXED.replace('path.resolve(', 'path.join(')],
    ['relative', FIXED.replace('!file.startsWith(FOLDER + path.sep)', "path.relative(FOLDER, file).startsWith('../')")],
    ['a list of all public files', `import fs from 'node:fs';
import path from 'node:path';
import { app } from './app.js';
const FOLDER = '/srv/app/documents';
const list = (folder) => fs.readdirSync(path.join(FOLDER, folder)).flatMap((name) => {
  const file = path.join(folder, name);
  return fs.statSync(path.join(FOLDER, file)).isDirectory() ? list(file) : [file];
});
const DOCUMENTS = new Set(list('.'));
app.get('/download', (req, res) => {
  if (!DOCUMENTS.has(req.query.file)) return res.sendStatus(404);
  res.send(fs.readFileSync(path.join(FOLDER, req.query.file), 'utf8'));
});`],
    ['promises and an error status for a missing file', FIXED.replace('(req, res) =>', 'async (req, res) =>').replace(/ {2}if \(!fs[\s\S]*\n\}\);/, `  try {
    res.send(await fs.promises.readFile(file, 'utf8'));
  } catch {
    res.sendStatus(404);
  }
});`)],
  ])('accepts %s', async (_name, code) => {
    expect((await run(code)).statuses).toEqual(PASS);
  });
});

describe('incomplete and wrong solutions', () => {
  it('notices a folder with a similar name', async () => {
    const { statuses, detail } = await run(WITHOUT_SLASH);
    expect(statuses).toEqual(['pass', 'pass', 'pass', 'fail', 'waiting']);
    expect(detail('neighbour')).toBe('Request 9 for ../documents-draft/school.txt received /srv/app/documents-draft/school.txt.');
  });

  it('notices code that removes "../" from the text', async () => {
    const { detail } = await run(START_JS.replace('req.query.file)', "req.query.file.replaceAll('../', ''))"));
    expect(detail('outside')).toBe('Request 7 for ....//config/keys.json received /srv/app/config/keys.json.');
  });

  it('notices code that refuses two dots anywhere, or only at the start', async () => {
    const refuse = (condition: string) => START_JS.replace('  const file', `  if (req.query.file.${condition}) return res.sendStatus(400);\n  const file`);
    expect((await run(refuse("includes('..')"))).detail('public')).toBe('Request 3 for minutes/budget..final.txt got status 400.');
    expect((await run(refuse("startsWith('..')"))).detail('outside')).toBe('Request 6 for forms/../../config/keys.json received /srv/app/config/keys.json.');
  });

  it('notices resolve without a check, and an error of the server', async () => {
    expect((await run(START_JS.replace('path.join', 'path.resolve').replace('req.query.file)', "req.query.file.replaceAll('..', ''))"))).detail('outside')).toBe('Request 8 for /etc/passwd received /etc/passwd.');
    expect((await run(FIXED.replace('  if (!fs.existsSync(file)) return res.sendStatus(404);\n', ''))).detail('missing')).toMatch(/^Request 4 for forms\/boats\.txt got status 500 \(ENOENT/);
  });
});
