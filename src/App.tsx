import { lazy, Suspense, useMemo } from "react";
import { HashRouter, Link, Route, Routes } from "react-router-dom";
import { screens, type ScreenInfo } from "./screens";
import { ScreenIndex } from "./ScreenIndex";

// HashRouter keeps every route working on static hosting (GitHub Pages) and in the
// team workspace preview without server configuration.
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<ScreenIndex />} />
        {screens.map((s) => (
          <Route key={s.id} path={s.path} element={<ScreenRoute screen={s} />} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </HashRouter>
  );
}

function ScreenRoute({ screen }: { screen: ScreenInfo }) {
  const Screen = useMemo(() => (screen.load ? lazy(screen.load) : null), [screen]);
  if (!Screen) {
    return (
      <main className="app-message">
        <h1>{screen.title}</h1>
        <p>המסך הזה עוד לא נבנה.</p>
        <Link to="/">חזרה לכל המסכים</Link>
      </main>
    );
  }
  return (
    <Suspense fallback={<main className="app-message">טוען…</main>}>
      <Screen />
    </Suspense>
  );
}

function NotFound() {
  return (
    <main className="app-message">
      <h1>העמוד לא נמצא</h1>
      <Link to="/">חזרה לכל המסכים</Link>
    </main>
  );
}
