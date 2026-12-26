import { useId, useRef, type ReactNode, type ToggleEvent } from 'react';
import { GLOSSARY, type TermId } from '../glossary';
import type { GlossaryEntry } from '../types';
import styles from './Term.module.css';

const MARGIN = 12;

/** A word in a text that opens its definition. Works with mouse, touch and keyboard. */
export function Term({ id, children }: { id: TermId; children?: ReactNode }) {
  const entry: GlossaryEntry = GLOSSARY[id];
  const button = useRef<HTMLButtonElement>(null);
  const popover = useId();

  function place(event: ToggleEvent<HTMLSpanElement>) {
    if (event.newState !== 'open' || !button.current) return;
    const card = event.currentTarget;
    const word = button.current.getBoundingClientRect();
    const below = word.bottom + 8;
    const top = below + card.offsetHeight + MARGIN > window.innerHeight ? word.top - card.offsetHeight - 8 : below;
    const left = Math.min(word.left, document.documentElement.clientWidth - card.offsetWidth - MARGIN);
    card.style.top = `${Math.max(MARGIN, top) + window.scrollY}px`;
    card.style.left = `${Math.max(MARGIN, left) + window.scrollX}px`;
  }

  return (
    <>
      <button ref={button} type="button" className={styles.word} popoverTarget={popover}>
        {children ?? entry.name}
      </button>
      {/* Spans, because a term can be part of a paragraph. */}
      <span id={popover} popover="auto" className={styles.card} onToggle={place}>
        <strong>{entry.name}</strong>
        <span>{entry.short}</span>
        {entry.example && <code className={styles.example}>{entry.example}</code>}
      </span>
    </>
  );
}
