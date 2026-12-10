import { Link } from "react-router-dom";
import "./home.css";

const opportunities = [
  { title: "יוזמה משלי", text: "יש לך רעיון? פותחים פרויקט, מגייסים צוות ומתחילים לעבוד." },
  { title: "ליווי ממנטורים", text: "אנשי מקצוע מהתעשייה שמלווים אותך צעד אחרי צעד." },
  { title: "בריפים של חברות", text: "אתגרים אמיתיים מהשטח – ניסיון שאפשר לשים בקורות חיים." },
];

export default function HomeScreen() {
  return (
    <main className="home">
      <header>
        <h1>
          <bdi dir="ltr">
            Just <span>Jr.</span> It.
          </bdi>
        </h1>
        <p>לא מחכים להזדמנות. יוצרים אותה.</p>
      </header>
      <section className="home-cards" aria-label="הזדמנויות">
        {opportunities.map((o) => (
          <article key={o.title} className="home-card">
            <h2>{o.title}</h2>
            <p>{o.text}</p>
          </article>
        ))}
      </section>
      <button className="home-cta" type="button">
        בואו נתחיל
      </button>
      <Link className="home-back" to="/">
        → חזרה לכל המסכים
      </Link>
    </main>
  );
}
