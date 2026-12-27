import { useCallback, useSyncExternalStore } from 'react';

/** Everything that TechLab remembers about one scenario. It never leaves this browser. */
export interface ScenarioProgress {
  /** Text in the editor, also when it was never run. */
  draft?: string;
  /** Last solution that ran without an error. */
  lastRun?: string;
  hintsShown: number;
  checksPassed: number;
  checksTotal: number;
  /** Stays set after a reset, so the home page still shows the scenario as solved. */
  solved: boolean;
  /** The explanation opens with the first complete solution and closes on reset. */
  explanationOpen: boolean;
  /** Time of the last change in milliseconds. The home page offers the latest scenario first. */
  usedAt: number;
}

type Store = Record<string, ScenarioProgress>;

const STORAGE_KEY = 'techlab.progress.v1';
const EMPTY: ScenarioProgress = { hintsShown: 0, checksPassed: 0, checksTotal: 0, solved: false, explanationOpen: false, usedAt: 0 };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0);
const text = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** Reads saved progress and drops anything that does not have the expected shape. */
export function parseProgress(raw: string | null): Store {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return {};
    return Object.fromEntries(
      Object.entries(data)
        .filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
        .map(([key, value]) => [
          key,
          {
            draft: text(value.draft),
            lastRun: text(value.lastRun),
            hintsShown: count(value.hintsShown),
            checksPassed: count(value.checksPassed),
            checksTotal: count(value.checksTotal),
            solved: value.solved === true,
            explanationOpen: value.explanationOpen === true,
            usedAt: count(value.usedAt),
          },
        ]),
    );
  } catch {
    return {};
  }
}

let store: Store | undefined;
const listeners = new Set<() => void>();

function readStore(): Store {
  if (!store) {
    try {
      store = parseProgress(localStorage.getItem(STORAGE_KEY));
    } catch {
      store = {}; // Storage is blocked. Progress then lasts until the tab closes.
    }
  }
  return store;
}

function updateProgress(key: string, change: Partial<ScenarioProgress>) {
  const current = readStore();
  store = { ...current, [key]: { ...EMPTY, ...current[key], ...change, usedAt: Date.now() } };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Same as above: keep working without saved progress.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAllProgress(): Store {
  return useSyncExternalStore(subscribe, readStore);
}

export function useProgress(key: string) {
  const progress = useAllProgress()[key] ?? EMPTY;
  const update = useCallback((change: Partial<ScenarioProgress>) => updateProgress(key, change), [key]);
  return [progress, update] as const;
}
