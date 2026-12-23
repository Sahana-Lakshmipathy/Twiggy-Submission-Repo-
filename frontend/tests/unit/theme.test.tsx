import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import { fakeBackend, openApp } from "./helpers";

const root = document.documentElement;
afterEach(() => root.removeAttribute("style"));

test("the theme button switches the page and remembers the choice", async () => {
  const user = userEvent.setup();
  fakeBackend({});
  root.style.colorScheme = "light"; // index.html sets this before React starts
  openApp();
  await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));
  expect(root.style.colorScheme).toBe("dark");
  expect(localStorage.getItem("twiggy.theme")).toBe("dark");
  await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
  expect(root.style.colorScheme).toBe("light");
  expect(localStorage.getItem("twiggy.theme")).toBe("light");
});
