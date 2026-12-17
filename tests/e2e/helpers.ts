import { expect, type Browser, type Page } from "@playwright/test";

let n = 0;
export function uniqueName(prefix: string) {
  n += 1;
  return `${prefix}${Date.now().toString(36)}${n}`.toLowerCase();
}

export async function signUp(page: Page, opts: { username?: string; displayName?: string; password?: string; next?: string } = {}) {
  const username = opts.username ?? uniqueName("u");
  const password = opts.password ?? "hemmelig123";
  await page.goto(opts.next ? `/signup?next=${encodeURIComponent(opts.next)}` : "/signup");
  await page.getByLabel("Navn", { exact: true }).fill(opts.displayName ?? "Test Person");
  await page.getByLabel("Brugernavn", { exact: true }).fill(username);
  await page.getByLabel("Adgangskode", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Opret konto" }).click();
  return { username, password };
}

export async function logIn(page: Page, username: string, password = "hemmelig123") {
  await page.goto("/login");
  await page.getByLabel("Brugernavn", { exact: true }).fill(username);
  await page.getByLabel("Adgangskode", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log ind" }).click();
}

/** Signs up a new user, creates a household and lands on /plan. */
export async function newHousehold(page: Page, name = "Familien Test") {
  const creds = await signUp(page);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Husstandens navn").fill(name);
  await page.getByRole("button", { name: "Opret", exact: true }).click();
  await expect(page).toHaveURL(/\/plan/);
  return creds;
}

export async function newContext(browser: Browser) {
  const ctx = await browser.newContext();
  return { ctx, page: await ctx.newPage() };
}

/** Imports a recipe through the fake import seam and saves it (optionally renamed). */
export async function addRecipe(page: Page, title?: string, url = "https://mad.test/lasagne") {
  await page.goto("/recipes/import");
  await page.getByLabel("Link til opskriften").fill(url);
  await page.getByRole("button", { name: "Hent opskrift" }).click();
  await expect(page.getByLabel("Titel")).not.toHaveValue("");
  if (title) await page.getByLabel("Titel").fill(title);
  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
}

/** Plans `title` on the n-th day card (0-based) of the week shown at /plan. */
export async function planDinner(page: Page, dayIndex: number, title: string) {
  const card = page.locator('[data-testid^="day-"]').nth(dayIndex);
  await card.getByRole("button").first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: new RegExp(title) }).click();
  await sheet.getByRole("button", { name: "Sæt på planen" }).click();
  await expect(sheet).toBeHidden();
}
