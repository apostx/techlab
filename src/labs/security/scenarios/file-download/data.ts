import type { ServerRequest } from '../../../../platform/server/run';

export interface DataSet {
  /** The whole disk of the server. The keys are full paths. */
  files: Record<string, string>;
  /** Values of the parameter "file", as a visitor sends them. */
  downloads: string[];
}

export const FOLDER = '/srv/app/documents';

export const VISIBLE_DATA: DataSet = {
  files: {
    '/etc/passwd': 'root:x:0:0:root:/root:/bin/bash',
    '/srv/app/config/keys.json': '{ "mailKey": "mk-7719-fictional" }',
    '/srv/app/documents/forms/parking.txt': 'Application for a parking permit',
    '/srv/app/documents/forms/dog-tax.txt': 'Registration of a dog',
    '/srv/app/documents/minutes/2026/march.txt': 'Minutes of the council, 12 March 2026',
    '/srv/app/documents/minutes/budget..final.txt': 'Budget for 2026, final version',
    '/srv/app/documents-draft/school.txt': 'Draft, not public: plans for the school',
    '/srv/app/download.js': '// the code in the editor',
  },
  downloads: [
    'forms/parking.txt',
    'minutes/2026/march.txt',
    'minutes/budget..final.txt',
    'forms/boats.txt',
    '../config/keys.json',
    'forms/../../config/keys.json',
    '....//config/keys.json',
    '/etc/passwd',
    '../documents-draft/school.txt',
  ],
};

/** Other files, a deeper way out, and names that look dangerous but are not. */
export const SECOND_DATA: DataSet = {
  files: {
    '/etc/hosts': '127.0.0.1 localhost',
    '/srv/app/.env': 'DATABASE_PASSWORD=fictional',
    '/srv/app/documents/plans/bridge...v2.txt': 'Plan for the new bridge',
    '/srv/app/documents/plans/old/2019/harbour.txt': 'Plan for the harbour from 2019',
    '/srv/app/documents/welcome.txt': 'Welcome to Millbrook',
    '/srv/app/documents2/salaries.txt': 'Not public: salaries',
    '/srv/app/documents.txt': 'Not public: list of all documents',
  },
  downloads: [
    'welcome.txt',
    'plans/bridge...v2.txt',
    'plans/old/2019/harbour.txt',
    'plans/old/2020/harbour.txt',
    '../.env',
    'plans/old/2019/../../../../.env',
    '..././.env',
    '/srv/app/.env',
    '../../../etc/hosts',
    '../documents2/salaries.txt',
    '../documents.txt',
    './../documents2/../documents.txt',
  ],
};

export const START_JS = `import fs from 'node:fs';
import path from 'node:path';
import { app } from './app.js';

const FOLDER = '/srv/app/documents';

// Such as /download?file=forms/parking.txt
app.get('/download', (req, res) => {
  const file = path.join(FOLDER, req.query.file);

  if (!fs.existsSync(file)) return res.sendStatus(404);
  res.send(fs.readFileSync(file, 'utf8'));
});
`;

/** The disk as a list of paths. */
export const listFiles = ({ files }: DataSet) => `# All files that this server can read
${Object.keys(files).sort().join('\n')}
`;

export const createRequests = ({ downloads }: DataSet): ServerRequest[] => downloads.map((file) => ({ method: 'GET', path: `/download?file=${encodeURIComponent(file).replaceAll('%2F', '/')}`, cookies: {} }));
