import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { cityAt } from "../../src/location";
import type { Profile } from "../../src/types";
import { fakeBackend, json, openApp, profile } from "./helpers";

type Answer = (found: PositionCallback, failed: PositionErrorCallback) => void;

/** Opens the profile page in a browser that answers like this. */
function openProfile(answer: Answer, changes: Partial<Profile> = {}) {
  const getCurrentPosition = vi.fn<Geolocation["getCurrentPosition"]>((found, failed) => answer(found, failed!));
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
  const { calls } = fakeBackend({
    "GET /api/profile": () => json({ ...profile, ...changes }),
    "PUT /api/profile": (body) => json({ ...profile, ...(body as object) }),
  });
  openApp("/profile");
  return { getCurrentPosition, saved: () => calls.findLast((call) => call.route === "PUT /api/profile")?.body };
}

const at = (latitude: number, longitude: number, accuracy: number): Answer => {
  return (found) => found({ coords: { latitude, longitude, accuracy } } as GeolocationPosition);
};
const locate = async () => userEvent.click(await screen.findByRole("button", { name: "Use my current location" }));

test("points belong to the nearest city, or to none", () => {
  expect(cityAt([12.9352, 77.6245])).toBe("Bengaluru");
  expect(cityAt([28.4595, 77.0266])).toBe("Delhi"); // Gurugram
  expect(cityAt([15.2993, 74.124])).toBeUndefined(); // Goa
});

test("a rough location says so, switches the city and keeps what was typed meanwhile", async () => {
  let answer = () => {};
  const { getCurrentPosition, saved } = openProfile((found) => {
    answer = () => at(12.9352, 77.6245, 12_400)(found, () => {});
  });
  await locate();
  expect(getCurrentPosition.mock.calls[0]![2]).toMatchObject({ enableHighAccuracy: true });
  await userEvent.type(screen.getByLabelText("Delivery address"), " 12");
  answer();
  await screen.findByText(/only right to about 12 km/);
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "City" }).value).toBe("Bengaluru");
  await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(/^Saved/);
  expect(saved()).toMatchObject({ city: "Bengaluru", lat: 12.9352, lng: 77.6245, address: `${profile.address} 12` });
});

test.each<[string, Answer, RegExp]>([
  ["is far from every city", at(15.2993, 74.124, 20), /outside the cities/],
  ["is blocked", (_, failed) => failed({ code: 1 } as GeolocationPositionError), /blocks location/],
  ["takes too long", (_, failed) => failed({ code: 3 } as GeolocationPositionError), /took too long/],
])("a location that %s changes nothing and says why", async (_, answer, message) => {
  openProfile(answer);
  await locate();
  await screen.findByText(message);
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "City" }).value).toBe(profile.city);
});

test("a pin replaces an address that only named the city", async () => {
  const { saved } = openProfile(at(12.9352, 77.6245, 20), { address: "Pune city centre" });
  await locate();
  await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(/^Saved/);
  expect(saved()).toMatchObject({ city: "Bengaluru", address: null });
});

test("clicking the map moves the pin", async () => {
  const { saved } = openProfile(() => {});
  const map = await screen.findByRole("group", { name: "Map" });
  await waitFor(() => expect(map.querySelector(".leaflet-marker-icon")).toBeTruthy());
  await userEvent.pointer({ keys: "[MouseLeft]", target: map, coords: { clientX: 40, clientY: 30 } });
  await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(/^Saved/);
  expect(saved()).not.toMatchObject({ lat: profile.lat, lng: profile.lng });
});
