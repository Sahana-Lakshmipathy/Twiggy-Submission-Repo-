import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeBackend, json, openApp, openProfileMenu, refusal } from "./helpers";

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

  await openProfileMenu(user);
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

const needsProfile = () => refusal(409, "profile_needed", "Tell us your diet, allergies and city first");

test("signing up asks for three things, then get started fills in the profile", async () => {
  const user = userEvent.setup();
  const { calls, count } = fakeBackend({
    "POST /api/auth/signup": () => json({ access_token: "fresh" }, 201),
    "GET /api/profile": needsProfile,
    "PUT /api/profile": (body) => json(body),
  });
  openApp("/signup", null);
  expect(screen.getAllByRole("textbox")).toHaveLength(2); // the password is not a textbox
  await user.type(screen.getByLabelText("Username"), "asha");
  await user.type(screen.getByLabelText("Email"), "asha@example.com");
  await user.type(screen.getByLabelText(/^Password/), "password123");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("heading", { name: "Let's get you started" });
  expect(calls[0]?.body).toEqual({ username: "asha", email: "asha@example.com", password: "password123" });

  await user.click(screen.getByLabelText("Jain"));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByLabelText("Peanut"));
  await user.click(screen.getByLabelText("Tree nuts"));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.selectOptions(screen.getByLabelText("City"), "Delhi");
  await user.type(screen.getByLabelText(/Budget/), "400");
  expect(count("GET /api/dishes")).toBe(0); // the shop stays closed until the profile is saved
  await user.click(screen.getByRole("button", { name: "Start ordering" }));
  await screen.findByRole("heading", { name: "What are you hungry for?" });
  expect(calls.find((call) => call.route === "PUT /api/profile")?.body).toEqual({
    diet: "jain",
    allergens: ["peanut", "tree_nut"],
    city: "Delhi",
    address: null,
    lat: null,
    lng: null,
    budget: 400,
  });
});

test("an account without a profile gets started on any page, and going back keeps the answers", async () => {
  const user = userEvent.setup();
  fakeBackend({ "GET /api/profile": needsProfile, "PUT /api/profile": () => new Response("", { status: 500 }) });
  openApp("/orders");
  await user.click(await screen.findByLabelText("Eggetarian"));
  await user.click(screen.getByRole("button", { name: "Next" }));
  screen.getByText("Step 2 of 3");
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText<HTMLInputElement>("Eggetarian").checked).toBe(true);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Start ordering" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Something went wrong");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Start ordering" }).disabled).toBe(false);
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

test.each(["/", "/signup"])("the eye shows and hides the password on %s", async (path) => {
  const user = userEvent.setup();
  fakeBackend({});
  openApp(path, null);
  const password = screen.getByLabelText<HTMLInputElement>("Password");
  await user.type(password, "password123");
  expect(password.type).toBe("password");
  await user.click(screen.getByRole("button", { name: "Show password" }));
  expect(password.type).toBe("text");
  expect(password.value).toBe("password123");
  await user.click(screen.getByRole("button", { name: "Hide password" }));
  expect(password.type).toBe("password");
  expect(screen.queryByRole("link", { name: "Photo credits" })).toBeNull();
});

test("the sign-up form says what is wrong under each field", async () => {
  const user = userEvent.setup();
  const { count } = fakeBackend({
    "POST /api/auth/signup": () => refusal(409, "username_taken", "Username already taken"),
  });
  openApp("/signup", null);
  const username = screen.getByLabelText("Username");
  const submit = screen.getByRole("button", { name: "Create account" });

  await user.click(submit);
  for (const text of ["Enter your username", "Enter your email", "Enter your password"]) screen.getByText(text);
  expect(document.activeElement).toBe(username);
  expect(username.getAttribute("aria-invalid")).toBe("true");

  await user.type(username, "test user1");
  screen.getByText("Usernames can't have spaces");
  await user.clear(username);
  await user.type(username, "asha");
  expect(username.getAttribute("aria-invalid")).toBeNull();
  await user.type(screen.getByLabelText("Email"), "asha@example");
  screen.getByText("Enter an email like name@example.com");
  await user.type(screen.getByLabelText("Email"), ".com");
  await user.type(screen.getByLabelText("Password"), "short");
  await user.click(submit);
  screen.getByText("Use at least 8 characters");
  expect(count("POST /api/auth/signup")).toBe(0);

  await user.type(screen.getByLabelText("Password"), "er password");
  await user.click(submit);
  await screen.findByText("Username already taken");
  await user.type(username, "2");
  expect(screen.queryByText("Username already taken")).toBeNull();
});

test("a field is only checked once it is filled in and left", async () => {
  const user = userEvent.setup();
  openApp("/login", null);
  await user.click(screen.getByLabelText("Username"));
  await user.tab();
  expect(screen.queryByText("Enter your username")).toBeNull();
  await user.type(screen.getByLabelText("Username"), "a!");
  expect(screen.queryByText(/^Use only letters/)).toBeNull();
  await user.tab();
  screen.getByText("Use only letters, digits and underscores");
});

test("without Remember me the login lasts as long as the tab", async () => {
  const user = userEvent.setup();
  fakeBackend({
    "POST /api/auth/login": () => json({ access_token: "fresh" }),
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
  });
  openApp("/", null);
  await user.type(screen.getByLabelText("Username"), "asha");
  await user.type(screen.getByLabelText("Password"), "password123");
  await user.click(screen.getByLabelText("Remember me"));
  await user.click(screen.getByRole("button", { name: "Log in" }));
  await screen.findByRole("heading", { name: "What are you hungry for?" });
  expect(localStorage.getItem("twiggy.token")).toBeNull();
  expect(sessionStorage.getItem("twiggy.token")).toBe("fresh");
  await openProfileMenu(user);
  await user.click(screen.getByRole("button", { name: "Log out" }));
  expect(sessionStorage.getItem("twiggy.token")).toBeNull();
});

test("the home and profile pages show the username, which can't be edited", async () => {
  fakeBackend({});
  const { unmount } = openApp();
  await screen.findByText("Hi asha");
  unmount();
  openApp("/profile");
  await screen.findByText("asha");
  expect(screen.queryByLabelText("Username")).toBeNull();
  expect(screen.queryByDisplayValue("asha")).toBeNull();
});
