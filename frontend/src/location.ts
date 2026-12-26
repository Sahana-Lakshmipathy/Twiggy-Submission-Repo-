/** Where the user is, and which of Twiggy's cities that is in. */

export type Point = [lat: number, lng: number];

/** The same points as CITY_CENTRES in backend/app/delivery/service.py. */
export const CITY_CENTRES: Record<string, Point> = {
  Bengaluru: [12.968, 77.5871],
  Chennai: [13.0689, 80.2747],
  Delhi: [28.6225, 77.2146],
  Hyderabad: [17.3892, 78.4804],
  Mumbai: [19.059, 72.8782],
  Pune: [18.5116, 73.8745],
};
const MAX_KM_FROM_CENTRE = 50;
const KM_PER_DEGREE = 111;
const TIMEOUT_MS = 15_000;

const PROBLEMS: Record<number, string> = {
  1: "Your browser blocks location for this site. Allow it there, or move the pin yourself.",
  2: "Your device couldn't work out where it is. Move the pin yourself.",
  3: "Finding you took too long. Try again, or move the pin yourself.",
};

/** The city this point belongs to, or undefined when Twiggy doesn't deliver there. */
export function cityAt([lat, lng]: Point): string | undefined {
  const distances = Object.entries(CITY_CENTRES).map(([city, centre]) => ({
    city,
    km: KM_PER_DEGREE * Math.hypot(lat - centre[0], (lng - centre[1]) * Math.cos((lat * Math.PI) / 180)),
  }));
  const nearest = distances.reduce((best, next) => (next.km < best.km ? next : best));
  return nearest.km <= MAX_KM_FROM_CENTRE ? nearest.city : undefined;
}

/** The best position the browser has. Phones use GPS; computers guess from the network and can be kilometres off. */
export function findMe(): Promise<{ point: Point; metresOff: number }> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ point: [coords.latitude, coords.longitude], metresOff: coords.accuracy }),
      ({ code }) => reject(new Error(PROBLEMS[code])),
      { enableHighAccuracy: true, timeout: TIMEOUT_MS },
    ),
  );
}
