import { Link } from "react-router";
import credits from "../assets/food/credits.json";

/** The photo licences ask for the author, the source, the licence and a note of any change. */
export function CreditsPage() {
  return (
    <main className="credits">
      <Link to="/">Back to Twiggy</Link>
      <h1>Photo credits</h1>
      <p className="lede">The food photos come from Wikimedia Commons. We cropped and resized each one.</p>
      <ul>
        {credits.map((photo) => (
          <li key={photo.dish}>
            {photo.dish}: <a href={photo.source}>{photo.title}</a> by {photo.author},{" "}
            {photo.licence_url ? <a href={photo.licence_url}>{photo.licence}</a> : photo.licence}
          </li>
        ))}
      </ul>
    </main>
  );
}
