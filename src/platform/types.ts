import type { ComponentType, ReactNode } from 'react';

export type CheckStatus = 'pass' | 'fail' | 'waiting';

/** One acceptance criterion, evaluated against what the learner's solution actually does. */
export interface CheckResult {
  id: string;
  title: string;
  status: CheckStatus;
  detail: string;
}

/** Hints are shown one at a time, from a small clue to a guided walkthrough. */
export interface Hint {
  name: string;
  body: ReactNode;
}

export interface GlossaryEntry {
  name: string;
  short: ReactNode;
  more?: ReactNode;
  example?: string;
}

export interface ScenarioSummary {
  id: string;
  title: string;
  concepts: string;
  /** What the learner has to achieve, in one short sentence. */
  task: string;
  /** Scenarios without a component are listed as planned. */
  load?: () => Promise<{ default: ComponentType }>;
}

export interface Lab {
  id: string;
  title: string;
  scenarios: ScenarioSummary[];
}
