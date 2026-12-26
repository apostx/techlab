export interface WorkerRequest<Job> {
  id: number;
  jobs: Job[];
}

export type WorkerResponse<Outcome> = { type: 'ready' } | { type: 'failed' } | { type: 'done'; id: number; outcomes: Outcome[] };
