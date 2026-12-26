import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './ScenarioHeader.module.css';

interface Props {
  lab: string;
  title: string;
  situation: ReactNode;
  onReset: () => void;
  /** Present after a reset, until the learner continues to work. */
  onUndoReset?: () => void;
}

export function ScenarioHeader({ lab, title, situation, onReset, onUndoReset }: Props) {
  return (
    <header className="page">
      <div className={styles.bar}>
        <Link to="/" className={styles.brand} aria-label="TechLab, all scenarios">TechLab</Link>
        <span>{lab}</span>
        {onUndoReset ? (
          <button type="button" className="button onField" onClick={onUndoReset}>Undo reset</button>
        ) : (
          <button type="button" className="button onField" onClick={onReset}>Reset scenario</button>
        )}
      </div>
      <div className={styles.intro}>
        <h1>{title}</h1>
        <div className={styles.situation}>{situation}</div>
      </div>
    </header>
  );
}
