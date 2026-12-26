import { ALLERGENS, type Allergen, CITIES, DIETS, type Diet, type ProfileInput } from "../types";
import { DeliverySpot } from "./profile/DeliverySpot";
import { field, label, muted } from "./ui";

const choice =
  "flex h-12 items-center gap-3 rounded-lg border border-line px-4 text-sm font-medium hover:bg-sunken has-checked:border-brand has-checked:bg-brand-soft";
const choices = "mt-3 grid grid-cols-2 gap-3";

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
  onChange: (changes: Partial<ProfileInput>) => void;
}

/** The three parts of a profile. Get started asks for one at a time, the profile page shows them all. */
export function DietFields({ value, onChange }: Props) {
  return (
    <fieldset>
      <legend className="font-semibold">What do you eat?</legend>
      <div className={choices}>
        {(Object.keys(DIETS) as Diet[]).map((diet) => (
          <label key={diet} className={choice}>
            <input type="radio" name="diet" checked={value.diet === diet} onChange={() => onChange({ diet })} />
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
      allergens: value.allergens.includes(allergen)
        ? value.allergens.filter((a) => a !== allergen)
        : [...value.allergens, allergen],
    });
  return (
    <fieldset>
      <legend className="font-semibold">Any allergies?</legend>
      <p className={muted}>
        Dishes with these can never be added to your cart. Leave all of them empty if you have none.
      </p>
      <div className={choices}>
        {(Object.keys(ALLERGENS) as Allergen[]).map((allergen) => (
          <label key={allergen} className={choice}>
            <input type="checkbox" checked={value.allergens.includes(allergen)} onChange={() => toggle(allergen)} />
            {ALLERGENS[allergen]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DeliveryFields({ value, onChange }: Props) {
  return (
    <>
      <label className={label}>
        City
        <select
          className={field}
          value={value.city}
          onChange={(e) => onChange({ city: e.target.value, address: null, lat: null, lng: null })}
        >
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>
      <label className={label}>
        Delivery address
        <input
          className={field}
          value={value.address ?? ""}
          maxLength={200}
          autoComplete="street-address"
          placeholder="Flat, street and landmark"
          onChange={(e) => onChange({ address: e.target.value || null })}
        />
      </label>
      <DeliverySpot value={value} onChange={onChange} />
      <label className={label}>
        Budget per order, in rupees (optional)
        <input
          type="number"
          className={field}
          min={1}
          max={100000}
          value={value.budget ?? ""}
          onChange={(e) => onChange({ budget: e.target.value ? Number(e.target.value) : null })}
        />
      </label>
    </>
  );
}
