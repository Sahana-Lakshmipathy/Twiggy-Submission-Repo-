import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeBackend, json, openApp, refusal } from "./helpers";

test("logging in shows the shop, logging out forgets the token", async () => {
  const user = userEvent.setup();
  fakeBackend({
    "POST /api/auth/login": () => json({ access_token: "fresh" }),
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
  });
  openApp("/", null);
  await user.type(screen.getByLabelText("Username"), "asha");
  await user.type(screen.getByLabelText("Password"), "password123");
  await user.click(screen.getByRole("button", { name: "Log in" }));
  await screen.findByRole("heading", { name: "What are you hungry for?" });
  expect(localStorage.getItem("twiggy.token")).toBe("fresh");

  await user.click(screen.getByRole("button", { name: "Log out" }));
  await screen.findByRole("heading", { name: "Welcome back" });
  expect(localStorage.getItem("twiggy.token")).toBeNull();
});

test("a wrong password keeps the form usable", async () => {
  const user = userEvent.setup();
  fakeBackend({ "POST /api/auth/login": () => refusal(401, "invalid_credentials", "Invalid username or password") });
  openApp("/", null);
  await user.type(screen.getByLabelText("Username"), "asha");
  await user.type(screen.getByLabelText("Password"), "nope");
  await user.click(screen.getByRole("button", { name: "Log in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Invalid username or password");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Log in" }).disabled).toBe(false);
});

test("sign up sends diet, allergies, city and budget", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({ "POST /api/auth/signup": () => json({ access_token: "fresh" }, 201) });
  openApp("/signup", null);
  await user.type(screen.getByLabelText("Username"), "asha");
  await user.type(screen.getByLabelText(/^Password/), "password123");
  await user.click(screen.getByLabelText("Jain"));
  await user.click(screen.getByLabelText("Peanut"));
  await user.click(screen.getByLabelText("Tree nuts"));
  await user.selectOptions(screen.getByLabelText("City"), "Delhi");
  await user.type(screen.getByLabelText(/Budget/), "400");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("heading", { name: "What are you hungry for?" });
  expect(calls[0]?.body).toEqual({
    username: "asha",
    password: "password123",
    profile: {
      diet: "jain",
      allergens: ["peanut", "tree_nut"],
      city: "Delhi",
      address: null,
      lat: null,
      lng: null,
      budget: 400,
    },
  });
});

test("an expired session returns to the login page", async () => {
  fakeBackend({ "GET /api/profile": () => refusal(401, "unauthenticated", "Token is invalid or expired") });
  openApp();
  await screen.findByRole("heading", { name: "Welcome back" });
  await waitFor(() => expect(localStorage.getItem("twiggy.token")).toBeNull());
});

test("moving city drops the old coordinates, editing the budget keeps them", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({ "PUT /api/profile": (body) => json(body) });
  const saved = () => calls.filter((call) => call.route === "PUT /api/profile").at(-1)?.body;
  openApp("/profile");
  const budget = await screen.findByLabelText(/Budget/);
  await user.clear(budget);
  await user.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(/^Saved/);
  expect(saved()).toMatchObject({ budget: null, lat: 18.5, lng: 73.8, address: "FC Road" });
  await user.selectOptions(screen.getByLabelText("City"), "Mumbai");
  await user.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByText(/^Saved/);
  expect(saved()).toMatchObject({ city: "Mumbai", lat: null, lng: null, address: null });
});
