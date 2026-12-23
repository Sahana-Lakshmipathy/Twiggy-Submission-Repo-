import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { fakeBackend, json, openApp } from "./helpers";

test("a crash shows a message instead of a blank page", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  fakeBackend({ "GET /api/cart": () => json({ items: [], total: 0 }) }); // an older backend's cart
  openApp();
  expect((await screen.findByRole("alert")).textContent).toContain("Something went wrong");
  screen.getByRole("button", { name: "Reload" });
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
