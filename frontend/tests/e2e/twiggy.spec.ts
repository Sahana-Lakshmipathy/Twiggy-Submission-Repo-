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

const cart = (page: Page) => page.getByRole("dialog", { name: "Cart" });
/** Waits for the header to count the items, so a page change can't overtake an add. */
const openCart = (page: Page, items: number) =>
  page.getByRole("button", { name: `Cart ${items} item${items === 1 ? "" : "s"}` }).click();
const addFirstDish = (page: Page) => page.getByRole("button", { name: /^Add / }).first().click();

test("sign up, get started, change the profile, log out and back in", async ({ page }) => {
  const username = `web_${Date.now()}`;
  await page.goto("/signup");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(`${username}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Jain", { exact: true }).check();
  await page.reload(); // leaving halfway comes back to the same questions
  await page.getByLabel("Jain", { exact: true }).check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Peanut").check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("City").selectOption("Pune");
  await page.getByRole("button", { name: "Start ordering" }).click();
  await expect(page.getByText("Jain food in Pune, nothing with peanut")).toBeVisible();
  await expect(page.getByText(`Hi ${username}`)).toBeVisible();

  const openMenu = () => page.getByRole("button", { name: "Your account" }).click();
  await openMenu();
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByLabel("Soy").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();

  await openMenu();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("link", { name: "Browse" }).click(); // logging in returns to the page you left
  await expect(page.getByText("Jain food in Pune, nothing with peanut, soy")).toBeVisible();
});

test("find a dish, order it and watch it progress", async ({ page }) => {
  await openAs(page, { diet: "veg", allergens: ["peanut"] });
  await page.getByLabel("Price").selectOption("300");
  await page.getByLabel("Spice").selectOption("hot");
  await expect(page).toHaveURL(/max_price=300&spice=hot/);
  await expect(page.locator("main div[aria-busy=false]")).toBeVisible();
  await addFirstDish(page);
  await openCart(page, 1);
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/orders\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Being cooked" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cart", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "All orders" }).click();
  await expect(page.getByRole("list", { name: "Orders" }).getByRole("listitem")).toHaveCount(1);
});

test("one search finds a cuisine's restaurants and dishes, even misspelt", async ({ page }) => {
  await openAs(page);
  await page.getByRole("searchbox").fill("chineese food");
  await page.keyboard.press("Enter");
  const restaurants = page.getByRole("region", { name: "Restaurants" });
  await expect(restaurants.getByText(/^Chinese/).first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Fried Rice|Noodles|Manchurian|Kung Pao|Chilli Paneer/ }).first(),
  ).toBeVisible();
  await restaurants.getByRole("link").first().click();
  await expect(page).toHaveURL(/restaurants\/R\d+/);
});

test("an order over budget needs a second yes", async ({ page }) => {
  await openAs(page, { budget: 50 });
  await addFirstDish(page);
  await openCart(page, 1);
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
  await openCart(page, 1);
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByRole("heading", { name: "Cancelled" })).toBeVisible();
});

test("a menu shows why dishes are blocked, and two restaurants share a cart", async ({ page }) => {
  await openAs(page, { diet: "veg", allergens: ["gluten"] }, "/restaurants/R001");
  await page.getByLabel(/that don't fit your profile/).check();
  const blocked = page.locator("[data-blocked=true]");
  await expect(blocked.filter({ hasText: "contains gluten" }).first()).toBeVisible();
  await expect(blocked.getByRole("button")).toHaveCount(0);
  await addFirstDish(page);
  await expect(page.getByRole("button", { name: "Cart 1 item" })).toBeVisible();

  await page.getByRole("link", { name: "Orders" }).click(); // in the header, without opening the profile menu
  await expect(page.getByText("No orders yet")).toBeVisible();
  await page.goto("/restaurants/R007");
  await expect(page.getByText("cooked fresh.")).toBeVisible();
  await expect(page.getByText("only we are open")).toHaveCount(0);
  await addFirstDish(page);
  await openCart(page, 2);
  await expect(cart(page).getByRole("link", { name: "Dosa Junction 7" })).toBeVisible();
  await expect(cart(page).getByRole("link", { name: "Chaat Hub 1" })).toBeVisible();

  await cart(page).getByRole("link", { name: "Review order" }).click();
  await expect(page.getByText("you'll get 2 orders")).toBeVisible();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("list", { name: "Orders" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Cart", exact: true })).toBeVisible();
});

test("moving to another city explains what can't be delivered and lets you go on", async ({ page }) => {
  await openAs(page);
  await addFirstDish(page);
  await expect(page.getByRole("button", { name: "Cart 1 item" })).toBeVisible();
  await page.goto("/profile");
  await page.getByLabel("City").selectOption("Hyderabad");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "Service unavailable" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /is too far away$/ })).toBeVisible();
  await page.getByRole("button", { name: "Empty the cart" }).click();
  await expect(page.getByText("Your cart is empty")).toBeVisible();
  await page.goto("/restaurants/R001");
  await expect(page.getByRole("heading", { name: "Chaat Hub 1 is too far away" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add / })).toHaveCount(0);
});

test("works on a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openAs(page, { budget: 50 });
  await addFirstDish(page);
  await openCart(page, 1);
  await expect(cart(page).getByRole("heading", { name: "Your cart" })).toBeVisible();
  await cart(page).getByRole("link", { name: "Review order" }).click();
  await expect(page.getByRole("button", { name: "Place order" })).toBeVisible();
  const header = await page.getByRole("banner").boundingBox();
  expect(header!.height).toBeLessThan(70); // one line
  for (const path of [
    "/",
    "/credits",
    "/?show=restaurants",
    "/?q=dosa",
    "/restaurants/R001",
    "/checkout",
    "/profile",
    "/orders",
    "/genie",
  ]) {
    await page.goto(path);
    await expect(page.locator("[data-loading]")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("the theme is kept after a reload, and starts from the system's", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.goto("/login");
  const dark = await background();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect.poll(background).not.toBe(dark);
  const light = await background();
  await page.reload();
  expect(await background()).toBe(light);
});

test("scrolling down loads more, for dishes and restaurants", async ({ page }) => {
  await openAs(page);
  for (const [list, path] of [
    ["dishes", "/"],
    ["restaurants", "/?show=restaurants"],
  ] as const) {
    await page.goto(path);
    const items = page.getByRole("list", { name: list }).getByRole("listitem");
    await expect(items).toHaveCount(12);
    await items.last().scrollIntoViewIfNeeded();
    await expect.poll(() => items.count()).toBeGreaterThan(12);
  }
  await page.mouse.wheel(0, 9999);
  await expect(page.getByText(/^That's all \d+ restaurants/)).toBeVisible();
});

test("every photo on the page loads", async ({ page }) => {
  await openAs(page);
  await expect(page.getByRole("list", { name: "Dishes" }).getByRole("listitem")).toHaveCount(12);
  const photos = page.locator("main img");
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  expect(await photos.count()).toBeGreaterThanOrEqual(20); // eight cuisines and twelve dishes
});

test("Genie fills the screen and is honest about having no model", async ({ page }) => {
  await openAs(page);
  await page.getByRole("link", { name: "Ask Genie" }).click();
  await expect(page.getByRole("complementary", { name: "Your cart" })).toContainText("Your cart is empty");
  await page.getByLabel("Message Genie").fill("Something spicy");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toContainText("isn't connected to an AI model yet");
  const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(await overflow()).toBeLessThanOrEqual(0); // only the conversation scrolls
  await page.setViewportSize({ width: 375, height: 700 });
  await expect(page.getByLabel("Message Genie")).toBeInViewport();
  expect(await overflow()).toBeLessThanOrEqual(0);
});
