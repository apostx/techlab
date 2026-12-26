import type { Hint } from '../types';
import styles from './Hints.module.css';

interface Props {
  hints: Hint[];
  shown: number;
  onShowNext: () => void;
}

export function Hints({ hints, shown, onShowNext }: Props) {
  const next = hints[shown];
  return (
    <section className={styles.hints} aria-labelledby="hints-title">
      <h2 id="hints-title">Hints</h2>
      {shown === 0 && <p>Try the map and the files first. If you do not know how to go on, start with a small clue.</p>}
      <ol aria-live="polite">
        {hints.slice(0, shown).map((hint) => (
          <li key={hint.name}>
            <h3>{hint.name}</h3>
            {hint.body}
          </li>
        ))}
      </ol>
      {next && (
        <button type="button" className="button" onClick={onShowNext}>
          Show the {next.name.toLowerCase()}
        </button>
      )}
    </section>
  );
}
