import { Link } from "react-router-dom";
import { screens } from "./screens";

export function ScreenIndex() {
  return (
    <main className="screen-index">
      <h1>
        <bdi dir="ltr">Jr.</bdi> — כל המסכים
      </h1>
      <p>הרשימה מתעדכנת לבד: כל תיקייה ב־screens/ מופיעה כאן.</p>
      <ul>
        {screens.map((s) => (
          <li key={s.id} className={s.load ? "live" : "soon"}>
            {s.load ? <Link to={s.path}>{s.title}</Link> : <span>{s.title}</span>}
            <small dir="ltr">
              {s.id} · {s.status}
            </small>
            <em>{s.load ? "מוכן לצפייה" : "עוד לא נבנה"}</em>
          </li>
        ))}
      </ul>
    </main>
  );
}
