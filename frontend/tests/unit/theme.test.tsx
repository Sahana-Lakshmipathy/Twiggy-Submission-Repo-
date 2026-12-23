import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import { fakeBackend, json, openApp, openProfileMenu } from "./helpers";

const root = document.documentElement;
afterEach(() => root.removeAttribute("style"));

test("the theme button switches the page and remembers the choice", async () => {
  const user = userEvent.setup();
  fakeBackend({});
  root.style.colorScheme = "light"; // index.html sets this before React starts
  openApp();
  await openProfileMenu(user);
  await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));
  expect(root.style.colorScheme).toBe("dark");
  expect(localStorage.getItem("twiggy.theme")).toBe("dark");
  await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
  expect(root.style.colorScheme).toBe("light");
  expect(localStorage.getItem("twiggy.theme")).toBe("light");
});

test("the profile menu opens a page and closes, or closes on Escape or a click elsewhere", async () => {
  const user = userEvent.setup();
  fakeBackend({ "GET /api/orders": () => json([]) });
  openApp();
  const opener = screen.getByRole("button", { name: "Your account" });
  const isOpen = () => screen.queryByRole("button", { name: "Log out" }) !== null;

  await openProfileMenu(user);
  await user.click(within(opener.parentElement!).getByRole("link", { name: "Orders" }));
  await screen.findByRole("heading", { name: "Your orders" });
  expect(isOpen()).toBe(false);

  await openProfileMenu(user);
  await user.keyboard("{Escape}");
  expect(isOpen()).toBe(false);
  expect(document.activeElement).toBe(opener);

  await openProfileMenu(user);
  expect(isOpen()).toBe(true);
  await user.click(document.body);
  expect(isOpen()).toBe(false);
});
