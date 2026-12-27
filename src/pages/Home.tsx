import { Link, NavLink } from 'react-router';
import { labPath, LABS, progressKey, scenarioPath } from '../platform/catalogue';
import { useAllProgress, type ScenarioProgress } from '../platform/progress';
import { plural } from '../platform/text';
import type { Lab, ScenarioSummary } from '../platform/types';
import styles from './Home.module.css';

/** A scenario together with what the learner has done in it. */
interface Entry {
  scenario: ScenarioSummary;
  path: string;
  progress?: ScenarioProgress;
}

const isStarted = ({ progress }: Entry) => Boolean(progress?.checksTotal);
const isSolved = ({ progress }: Entry) => Boolean(progress?.solved);
const describeChecks = ({ progress }: Entry) => `${progress!.checksPassed} of ${progress!.checksTotal} checks pass`;

/** Shows all labs, or only one of them. */
export function Home({ labs }: { labs: Lab[] }) {
  const progress = useAllProgress();
  const entriesOf = (lab: Lab): Entry[] => lab.scenarios.map((scenario) => ({ scenario, path: scenarioPath(lab, scenario), progress: progress[progressKey(lab, scenario)] }));

  return (
    <div className={styles.home}>
      <header className={styles.side}>
        <Link to="/" className={styles.brand}>TechLab</Link>
        <p>Each scenario is a realistic problem from software development. You find the cause and repair it, in this browser.</p>
        <nav aria-label="Labs">
          <SideLink to="/" name="All scenarios" entries={LABS.flatMap(entriesOf)} />
          {LABS.map((lab) => <SideLink key={lab.id} to={labPath(lab)} name={lab.title} entries={entriesOf(lab)} />)}
        </nav>
        <p>No account, no installation. Your progress is saved only in this browser.</p>
      </header>
      <main className={styles.main}>
        <NextStep entries={labs.flatMap(entriesOf)} />
        {labs.map((lab) => (
          <section key={lab.id} aria-labelledby={lab.id}>
            <h2 id={lab.id}>{lab.title}</h2>
            <div className={styles.columns} aria-hidden="true">
              <span>Scenario</span>
              <span>Concepts</span>
              <span>Your task</span>
              <span>Status</span>
            </div>
            <ul className={styles.list}>
              {entriesOf(lab).map((entry) => <Row key={entry.path} entry={entry} />)}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}

function SideLink({ to, name, entries }: { to: string; name: string; entries: Entry[] }) {
  return (
    <NavLink to={to} end>
      <span>{name}</span> <span className={styles.count}>{entries.filter(isSolved).length} of {entries.length} solved</span>
    </NavLink>
  );
}

/** Offers the unsolved scenario that was used last, or else the first one that is still new. */
function NextStep({ entries }: { entries: Entry[] }) {
  const open = entries.filter((entry) => entry.scenario.load && !isSolved(entry));
  const [latest] = open.filter(isStarted).sort((a, b) => b.progress!.usedAt - a.progress!.usedAt);
  const next = latest ?? open[0];

  if (!next) {
    return (
      <div className={styles.next}>
        <div>
          <h1>You solved {entries.length === 1 ? 'the scenario' : `all ${plural(entries.length, 'scenario')}`}</h1>
          <p>You can open each one again. Your solutions are still there.</p>
        </div>
      </div>
    );
  }
  const verb = latest ? 'Continue' : 'Start';
  return (
    <div className={styles.next}>
      <div>
        <p className={styles.where}>{latest ? 'Where you stopped' : entries.some(isSolved) ? 'Next scenario' : 'A good place to start'}</p>
        <h1>{next.scenario.title}</h1>
        <p>{latest && `${describeChecks(latest)}. `}{next.scenario.task}</p>
      </div>
      <Link className="button primary" to={next.path} aria-label={`${verb}: ${next.scenario.title}`}>{verb}</Link>
    </div>
  );
}

function Row({ entry }: { entry: Entry }) {
  const { scenario, path } = entry;
  const status = !scenario.load ? 'planned' : isSolved(entry) ? 'solved' : isStarted(entry) ? 'started' : 'new';
  return (
    <li data-status={status}>
      <h3>{scenario.load ? <Link to={path}>{scenario.title}</Link> : scenario.title}</h3>
      <p className={styles.concepts}>{scenario.concepts}</p>
      <p>{scenario.task}</p>
      <p className={styles.status}>
        {status === 'solved' && <svg aria-hidden="true" viewBox="0 0 22 22" width="18" height="18"><circle cx="11" cy="11" r="10" /><path d="M6.8 11.4 9.8 14.2 15.2 8" /></svg>}
        {status === 'started' ? describeChecks(entry) : <span>{{ planned: 'Planned', solved: 'Solved', new: 'Not started' }[status]}</span>}
      </p>
    </li>
  );
}
