import dishes from "../../../data/dishes.json";
import { expect, test } from "vitest";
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

test("every photo is credited, with a licence that allows using it", () => {
  const files = Object.keys(import.meta.glob("../../src/assets/food/*.webp"));
  expect(credits).toHaveLength(files.length);
  for (const { dish, author, source, licence } of credits) {
    expect(dishPhoto(dish), dish).toBeTruthy();
    expect(author, dish).toBeTruthy();
    expect(source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(licence).toMatch(/^(CC BY(-SA)? |CC0|Public domain)/);
  }
});
