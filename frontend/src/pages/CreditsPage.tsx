import { Link } from "react-router";
import credits from "../assets/food/credits.json";
import { link } from "../components/ui";

/** The photo licences ask for the author, the source, the licence and a note of any change. */
export function CreditsPage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <Link to="/" className={`${link} justify-self-start`}>
        Back to Twiggy
      </Link>
      <h1>Photo credits</h1>
      <p className="text-muted">The food photos come from Wikimedia Commons. We cropped and resized each one.</p>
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
