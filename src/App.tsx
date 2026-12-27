import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { Home } from './pages/Home';
import { labPath, LABS, scenarioPath } from './platform/catalogue';

const ROUTES = LABS.flatMap((lab) =>
  lab.scenarios.flatMap((scenario) =>
    scenario.load ? [{ path: scenarioPath(lab, scenario), title: scenario.title, Page: lazy(scenario.load) }] : [],
  ),
);

export function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    const title = ROUTES.find((route) => route.path === pathname)?.title ?? LABS.find((lab) => labPath(lab) === pathname)?.title;
    document.title = title ? `${title} | TechLab` : 'TechLab';
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <Suspense fallback={<p className="page" style={{ paddingBlock: 40 }}>Loading the scenario…</p>}>
      <Routes>
        <Route path="/" element={<Home labs={LABS} />} />
        {LABS.map((lab) => (
          <Route key={lab.id} path={labPath(lab)} element={<Home labs={[lab]} />} />
        ))}
        {ROUTES.map(({ path, Page }) => (
          <Route key={path} path={path} element={<Page />} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <main className="page" style={{ paddingBlock: 64, display: 'grid', gap: 16, justifyItems: 'start' }}>
      <h1>This page does not exist</h1>
      <p>The link may be old or mistyped.</p>
      <Link className="button onField" to="/">Show all scenarios</Link>
    </main>
  );
}
