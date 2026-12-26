import type { CheckResult } from '../types';
import styles from './CheckList.module.css';

export const passed = (checks: CheckResult[]) => checks.filter((check) => check.status === 'pass').length;

export function CheckList({ checks, stale }: { checks: CheckResult[]; stale: boolean }) {
  return (
    <section className={styles.checks} aria-labelledby="checks-title">
      <div className={styles.head}>
        <h2 id="checks-title">Checks</h2>
        <strong role="status">{checks.length > 0 && `${passed(checks)} of ${checks.length} pass`}</strong>
      </div>
      {stale && <p className={styles.stale}>You changed the query. Run it to update the checks.</p>}
      <ul>
        {checks.map((check) => (
          <li key={check.id} data-status={check.status}>
            <svg aria-hidden="true" viewBox="0 0 22 22" width="22" height="22">
              <circle cx="11" cy="11" r="9" />
              {check.status === 'pass' && <path d="M6.8 11.4 9.8 14.2 15.2 8" />}
              {check.status === 'fail' && <path d="M8 8 14 14M14 8 8 14" />}
            </svg>
            <div>
              <h3>
                {check.title} <span className={check.status === 'fail' ? styles.fails : 'hidden'}>{check.status === 'pass' ? 'passes' : check.status === 'fail' ? 'fails' : 'waits'}</span>
              </h3>
              <p>{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
