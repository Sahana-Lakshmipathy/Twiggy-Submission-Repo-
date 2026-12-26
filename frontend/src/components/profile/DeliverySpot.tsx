import { GpsFixIcon } from "@phosphor-icons/react";
import { lazy, Suspense, useState } from "react";
import { CITY_CENTRES, cityAt, findMe, type Point } from "../../location";
import type { ProfileInput } from "../../types";
import { button, muted } from "../ui";

const PinMap = lazy(() => import("./PinMap")); // the map library is large and only needed here

const PLACEHOLDER_ADDRESS = / city centre$|^Pinned spot in /; // what the backend writes when none was typed
const ROUGH_METRES = 200;
const HINT = "Drag the pin or click the map to mark your door. Delivery times are measured from it.";
const TOO_FAR = `That is outside the cities Twiggy delivers in: ${Object.keys(CITY_CENTRES).join(", ")}.`;

interface Props {
  value: ProfileInput;
  onChange: (changes: Partial<ProfileInput>) => void;
}

/** Where the food goes: the browser's guess, corrected with a pin. */
export function DeliverySpot({ value, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(HINT);
  const isExact = value.lat !== null && value.lng !== null;
  const point: Point = isExact ? [value.lat!, value.lng!] : CITY_CENTRES[value.city]!;

  function moveTo(to: Point, noteThen = HINT) {
    const city = cityAt(to);
    setNote(city ? noteThen : TOO_FAR);
    if (!city) return;
    const isPlaceholder = PLACEHOLDER_ADDRESS.test(value.address ?? "");
    onChange({ city, lat: to[0], lng: to[1], ...(isPlaceholder && { address: null }) });
  }

  async function locate() {
    setBusy(true);
    try {
      const { point: found, metresOff } = await findMe();
      moveTo(found, metresOff > ROUGH_METRES ? rough(metresOff) : HINT);
    } catch (problem) {
      setNote((problem as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-3">
      <button
        type="button"
        className={`${button.secondary} justify-self-start`}
        disabled={busy}
        onClick={() => void locate()}
      >
        <GpsFixIcon aria-hidden /> {busy ? "Finding you…" : "Use my current location"}
      </button>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-sunken" />}>
        <PinMap point={point} isExact={isExact} onMove={moveTo} />
      </Suspense>
      <p className={muted} role="status">
        {note}
      </p>
    </div>
  );
}

function rough(metres: number) {
  const distance = metres < 1000 ? `${Math.round(metres / 100) * 100} m` : `${Math.round(metres / 1000)} km`;
  return `This is only right to about ${distance}, because computers have no GPS. Drag the pin to your door.`;
}
