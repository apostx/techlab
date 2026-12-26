import { useState } from 'react';
import { GLOSSARY, type TermId } from '../glossary';
import type { GlossaryEntry } from '../types';
import styles from './TermList.module.css';

/** The terms that a learner needs for a scenario, always in reach next to the work area. */
export function TermList({ ids }: { ids: TermId[] }) {
  const [selected, setSelected] = useState<TermId | undefined>(ids[0]);
  const entry: GlossaryEntry | undefined = selected && GLOSSARY[selected];

  return (
    <section className={styles.terms} aria-label="Terms in this scenario">
      <div className={styles.names}>
        {ids.map((id) => (
          <button key={id} type="button" aria-pressed={id === selected} onClick={() => setSelected(id)}>
            {GLOSSARY[id].name}
          </button>
        ))}
      </div>
      {entry && (
        <div className={styles.text} aria-live="polite">
          <p>{entry.short}</p>
          {(entry.more || entry.example) && (
            <details key={selected}>
              <summary>Read more<span className="hidden"> about {entry.name}</span></summary>
              {entry.more && <p>{entry.more}</p>}
              {entry.example && <pre>{entry.example}</pre>}
            </details>
          )}
        </div>
      )}
    </section>
  );
}
