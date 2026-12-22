import { expect, type Page, test } from "@playwright/test";

const PROFILE = { diet: "nonveg", allergens: [] as string[], city: "Bengaluru", budget: null as number | null };

/** Opens the app as a fresh user. */
async function openAs(page: Page, changes: Partial<typeof PROFILE> = {}, path = "/") {
  const response = await page.request.post(`${process.env.E2E_API_URL}/api/eval/token`, {
    data: { ...PROFILE, ...changes },
  });
  const { token } = await response.json();
  await page.addInitScript((value) => localStorage.setItem("twiggy.token", value), token);
  await page.goto(path);
}

const cart = (page: Page) => page.getByRole("complementary", { name: "Cart" });
const addFirstDish = (page: Page) => page.getByRole("button", { name: /^Add / }).first().click();

test("sign up, change the profile, log out and back in", async ({ page }) => {
  const username = `web_${Date.now()}`;
  await page.goto("/signup");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByLabel("Jain", { exact: true }).check();
  await page.getByLabel("Peanut").check();
  await page.getByLabel("City").selectOption("Pune");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Jain food in Pune, nothing with peanut")).toBeVisible();

  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByLabel("Soy").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("link", { name: "Browse" }).click(); // logging in returns to the page you left
  await expect(page.getByText("Jain food in Pune, nothing with peanut, soy")).toBeVisible();
});

test("find a dish, order it and watch it progress", async ({ page }) => {
  await openAs(page, { diet: "veg", allergens: ["peanut"] });
  await page.getByLabel("Price").selectOption("300");
  await page.getByLabel("Spice").selectOption("hot");
  await expect(page).toHaveURL(/max_price=300&spice=hot/);
  await expect(page.locator(".loaded[aria-busy=false]")).toBeVisible();
  await addFirstDish(page);
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/orders\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Being cooked" })).toBeVisible();
  await expect(cart(page).getByText("Nothing here yet")).toBeVisible();
  await page.getByRole("link", { name: "All orders" }).click();
  await expect(page.getByRole("list", { name: "Orders" }).getByRole("listitem")).toHaveCount(1);
});

test("an order over budget needs a second yes", async ({ page }) => {
  await openAs(page, { budget: 50 });
  await addFirstDish(page);
  await expect(cart(page).getByText(/over your ₹50 budget/)).toBeVisible();
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("alert")).toContainText("above your ₹50 budget");
  await page.getByRole("button", { name: /^Yes, order for/ }).click();
  await expect(page).toHaveURL(/orders\/[0-9a-f-]{36}/);
});

test("cancel a new order", async ({ page }) => {
  await openAs(page);
  await addFirstDish(page);
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByRole("heading", { name: "Cancelled" })).toBeVisible();
});

test("a menu shows why dishes are blocked, and another restaurant starts a new cart", async ({ page }) => {
  await openAs(page, { diet: "veg", allergens: ["gluten"] }, "/restaurants/R001");
  await page.getByLabel(/that don't fit your profile/).check();
  const blocked = page.locator(".row.blocked");
  await expect(blocked.filter({ hasText: "contains gluten" }).first()).toBeVisible();
  await expect(blocked.getByRole("button")).toHaveCount(0);
  await addFirstDish(page);
  await expect(cart(page).getByText("Chaat Hub 1")).toBeVisible();

  await page.goto("/restaurants/R007");
  await expect(page.getByText("cooked fresh.")).toBeVisible();
  await expect(page.getByText("only we are open")).toHaveCount(0);
  await addFirstDish(page);
  await page.getByRole("button", { name: "Clear it and add this" }).click();
  await expect(cart(page).getByRole("link", { name: "Dosa Junction 7" })).toBeVisible();
});

test("works on a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openAs(page, { budget: 50 });
  await addFirstDish(page);
  await page.getByRole("button", { name: /View cart 1 item/ }).click();
  await expect(cart(page).getByRole("heading", { name: "Your cart" })).toBeVisible();
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await expect(page.getByRole("button", { name: "Place order" })).toBeVisible();
  const header = await page.locator(".topbar").boundingBox();
  expect(header!.height).toBeLessThan(70); // one line
  for (const path of ["/", "/?show=restaurants", "/restaurants/R001", "/checkout", "/profile", "/orders"]) {
    await page.goto(path);
    await expect(page.locator(".skeleton")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
