import { Link } from "react-router";
import dishCredits from "../assets/food/credits.json";
import welcomeCredits from "../assets/welcome/credits.json";
import { link } from "../components/ui";

const credits = [...welcomeCredits, ...dishCredits];

/** The photo licences ask for the author, the source, the licence and a note of any change. */
export function CreditsPage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <Link to="/" className={`${link} justify-self-start`}>
        Back to Twiggy
      </Link>
      <h1>Photo credits</h1>
      <p className="text-muted">
        The food photos come from Wikimedia Commons. We cropped, rotated or resized each one, adjusted its colours and
        light, and set many of the dishes on a new background.
      </p>
      <ul className="divide-y divide-line">
        {credits.map((photo) => (
          <li key={photo.dish} className="py-3 text-sm wrap-anywhere">
            {photo.dish}:{" "}
            <a href={photo.source} className={link}>
              {photo.title}
            </a>{" "}
            by {photo.author},{" "}
            {photo.licence_url ? (
              <a href={photo.licence_url} className={link}>
                {photo.licence}
              </a>
            ) : (
              photo.licence
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
