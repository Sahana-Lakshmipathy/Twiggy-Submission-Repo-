import { Link } from "react-router";
import { ALLERGENS, DIETS, type Profile } from "../../types";
import { link } from "../ui";

/** What the results already leave out, in a sentence. */
export function ProfileSummary({ profile }: { profile: Profile }) {
  const avoiding = profile.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ");
  return (
    <p className="text-muted">
      {DIETS[profile.diet]} food in {profile.city}
      {avoiding && `, nothing with ${avoiding}`}.{" "}
      <Link to="/profile" className={link}>
        Change
      </Link>
    </p>
  );
}
