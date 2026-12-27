import type { ServerJob } from '../../../../platform/server/run';
import { RUN_JS } from './data';
import SIMULATION_JS from './simulation.js?raw';
import TOOLS_JS from './tools.js?raw';

export { TOOLS_JS };

export const serverJob = (solution: string): ServerJob => ({
  files: { 'rotate.js': solution, 'run.js': RUN_JS, 'tools.js': TOOLS_JS, 'simulation.js': SIMULATION_JS },
  entry: 'run.js',
  solution: 'rotate.js',
  requests: [{ method: 'GET', path: '/steps', cookies: {} }],
});
