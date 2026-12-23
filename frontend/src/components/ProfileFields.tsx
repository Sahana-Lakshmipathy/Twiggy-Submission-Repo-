import { LocateFixed } from "lucide-react";
import { useState } from "react";
import { ALLERGENS, type Allergen, CITIES, DIETS, type Diet, type ProfileInput } from "../types";

export const EMPTY_PROFILE: ProfileInput = {
  diet: "veg",
  allergens: [],
  city: "Bengaluru",
  address: null,
  lat: null,
  lng: null,
  budget: null,
};

interface Props {
  value: ProfileInput;
  onChange: (next: ProfileInput) => void;
}

/** The three parts of a profile. Get started asks for one at a time, the profile page shows them all. */
export function DietFields({ value, onChange }: Props) {
  return (
    <fieldset>
      <legend>What do you eat?</legend>
      <div className="choices">
        {(Object.keys(DIETS) as Diet[]).map((diet) => (
          <label key={diet} className="choice">
            <input
              type="radio"
              name="diet"
              checked={value.diet === diet}
              onChange={() => onChange({ ...value, diet })}
            />
            {DIETS[diet]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AllergyFields({ value, onChange }: Props) {
  const toggle = (allergen: Allergen) =>
    onChange({
      ...value,
      allergens: value.allergens.includes(allergen)
        ? value.allergens.filter((a) => a !== allergen)
        : [...value.allergens, allergen],
    });
  return (
    <fieldset>
      <legend>Any allergies?</legend>
      <p className="muted">
        Dishes with these can never be added to your cart. Leave all of them empty if you have none.
      </p>
      <div className="choices">
        {(Object.keys(ALLERGENS) as Allergen[]).map((allergen) => (
          <label key={allergen} className="choice">
            <input type="checkbox" checked={value.allergens.includes(allergen)} onChange={() => toggle(allergen)} />
            {ALLERGENS[allergen]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DeliveryFields({ value, onChange }: Props) {
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const set = (changes: Partial<ProfileInput>) => onChange({ ...value, ...changes });

  function locate() {
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        set({ lat: coords.latitude, lng: coords.longitude });
        setLocating("idle");
      },
      () => setLocating("failed"),
    );
  }

  return (
    <>
      <label>
        City
        <select value={value.city} onChange={(e) => set({ city: e.target.value, address: null, lat: null, lng: null })}>
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>
      <label>
        Delivery address
        <input
          value={value.address ?? ""}
          maxLength={200}
          autoComplete="street-address"
          placeholder={`${value.city} city centre`}
          onChange={(e) => set({ address: e.target.value || null })}
        />
      </label>
      <div className="locate">
        <button type="button" className="quiet" disabled={locating === "busy"} onClick={locate}>
          <LocateFixed aria-hidden /> {locating === "busy" ? "Finding you…" : "Use my current location"}
        </button>
        <p className="muted">
          {locating === "failed"
            ? "Your browser didn't share a location. Delivery times stay as they were."
            : value.lat === null
              ? "Delivery times are measured from the city centre."
              : "Delivery times are measured from your saved location."}
        </p>
      </div>
      <label>
        Budget per order, in rupees (optional)
        <input
          type="number"
          min={1}
          max={100000}
          value={value.budget ?? ""}
          onChange={(e) => set({ budget: e.target.value ? Number(e.target.value) : null })}
        />
      </label>
    </>
  );
}
