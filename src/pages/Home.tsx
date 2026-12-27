import { Link } from 'react-router';
import { allScenarios, LABS, progressKey, scenarioPath } from '../platform/catalogue';
import { useAllProgress, type ScenarioProgress } from '../platform/progress';
import type { Lab, ScenarioSummary } from '../platform/types';
import styles from './Home.module.css';

const OPEN = LABS.flatMap((lab) => allScenarios(lab).filter((scenario) => scenario.load).map((scenario) => ({ lab, scenario })));
const HAS_PLANNED = LABS.some((lab) => allScenarios(lab).some((scenario) => !scenario.load));

function describe(progress: ScenarioProgress | undefined) {
  if (progress?.solved) return 'Solved';
  if (progress?.checksTotal) return `${progress.checksPassed} of ${progress.checksTotal} checks pass`;
  return 'Not started';
}

export function Home() {
  const progress = useAllProgress();
  const next = OPEN.find(({ lab, scenario }) => !progress[progressKey(lab, scenario)]?.solved) ?? OPEN[0]!;
  const nextProgress = progress[progressKey(next.lab, next.scenario)];
  const verb = nextProgress?.solved ? 'Open again' : nextProgress?.checksTotal ? 'Continue' : 'Start';

  return (
    <>
      <header className={`page ${styles.bar}`}>
        <span className={styles.brand}>TechLab</span>
        <span>Your progress is saved only in this browser</span>
      </header>
      <main className={`page ${styles.home}`}>
        <div className={styles.intro}>
          <div>
            <h1>Follow the data to the point where it goes wrong</h1>
            <p>Each stop is a realistic engineering problem that you solve in the browser. You need no account and no installation.{HAS_PLANNED && ' Large stops are open, small stops are planned.'}</p>
          </div>
          <Link className={`button ${styles.start}`} to={scenarioPath(next.lab, next.scenario)}>
            {verb}: {next.scenario.title}
          </Link>
        </div>
        {LABS.map((lab) => (
          <section key={lab.id} className={styles.lab} data-lab={lab.id} aria-labelledby={lab.id}>
            <h2 id={lab.id}>{lab.title}</h2>
            <div className={styles.map}>
              <ol className={styles.line}>
                {lab.scenarios.map((scenario) => (
                  <Stop key={scenario.id} lab={lab} scenario={scenario} progress={progress[progressKey(lab, scenario)]} />
                ))}
              </ol>
              {lab.branch && (
                <div className={styles.branch}>
                  <h3 className={styles.branchTitle}>{lab.branch.title}</h3>
                  <ol className={styles.line}>
                    {lab.branch.scenarios.map((scenario) => (
                      <Stop key={scenario.id} lab={lab} scenario={scenario} progress={progress[progressKey(lab, scenario)]} />
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}

function Stop({ lab, scenario, progress }: { lab: Lab; scenario: ScenarioSummary; progress?: ScenarioProgress }) {
  return (
    <li data-open={Boolean(scenario.load)}>
      <h3>{scenario.load ? <Link to={scenarioPath(lab, scenario)}>{scenario.title}</Link> : scenario.title}</h3>
      <p>{scenario.concepts}</p>
      {scenario.load ? <p className={styles.status}>{describe(progress)}</p> : <span className="hidden">Planned</span>}
    </li>
  );
}
