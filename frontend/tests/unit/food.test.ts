import { readFileSync } from "node:fs";
import dishes from "../../../data/dishes.json";
import { expect, test } from "vitest";
import welcomeCredits from "../../src/assets/welcome/credits.json";
import credits from "../../src/assets/food/credits.json";
import { cuisinePhoto, dishPhoto } from "../../src/food";
import { CUISINES } from "../../src/types";

test("every dish in the dataset has a photo, and sizes share it", () => {
  expect([...new Set(dishes.map((dish) => dish.name))].filter((name) => !dishPhoto(name))).toEqual([]);
  expect(dishPhoto("Masala Dosa (Large)")).toBe(dishPhoto("Masala Dosa"));
});

test("every cuisine has photos for any restaurant", () => {
  for (const cuisine of CUISINES) {
    for (const id of ["R001", "R002", "R003", "R120"]) expect(cuisinePhoto(cuisine, id), cuisine).toBeTruthy();
  }
});

test("every dish photo is a 1200 by 900 WebP", () => {
  for (const file of Object.keys(import.meta.glob("../../src/assets/food/*.webp"))) {
    const bytes = readFileSync(new URL(file, import.meta.url));
    expect(bytes.toString("latin1", 8, 15), file).toBe("WEBPVP8");
    expect([bytes.readUInt16LE(26), bytes.readUInt16LE(28)], file).toEqual([1200, 900]);
  }
});

test("every photo is credited, with a licence that allows using it", () => {
  const files = Object.keys(import.meta.glob("../../src/assets/food/*.webp"));
  expect(credits).toHaveLength(files.length);
  expect(welcomeCredits).toHaveLength(Object.keys(import.meta.glob("../../src/assets/welcome/*.webp")).length);
  expect(credits.filter(({ dish }) => !dishPhoto(dish))).toEqual([]);
  for (const { dish, author, source, licence } of [...credits, ...welcomeCredits]) {
    expect(author, dish).toBeTruthy();
    expect(source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(licence).toMatch(/^(CC BY(-SA)? |CC0|Public domain)/);
  }
});
