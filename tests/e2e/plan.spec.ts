import { expect, test } from "@playwright/test";
import { addRecipe, newHousehold, planDinner } from "./helpers";

test.beforeEach(async ({ page }) => {
  await newHousehold(page);
  await addRecipe(page, "Lasagne");
  await addRecipe(page, "Suppe");
});

test("plan dinners for the week (AC-21 – AC-24)", async ({ page }) => {
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/plan\/\d{4}-\d{2}-\d{2}$/);
  const days = page.locator('[data-testid^="day-"]');
  await expect(days).toHaveCount(7);

  // pick a dinner: servings default to the household size (2)
  await days.nth(2).getByRole("button").first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByTestId("servings-value")).toHaveText("2");
  await sheet.getByRole("radio", { name: /Lasagne/ }).click();
  await sheet.getByRole("button", { name: "+" }).click();
  await sheet.getByRole("button", { name: "+" }).click();
  await sheet.getByRole("button", { name: "Sæt på planen" }).click();
  await expect(sheet).toBeHidden();
  await expect(days.nth(2)).toContainText("Lasagne");
  await expect(days.nth(2)).toContainText("4 pers.");

  // change the recipe in the same slot
  await days.nth(2).getByRole("button", { name: /Skift opskrift/ }).click();
  await expect(sheet.getByTestId("servings-value")).toHaveText("4");
  await sheet.getByRole("radio", { name: /Suppe/ }).click();
  await sheet.getByRole("button", { name: "Sæt på planen" }).click();
  await expect(days.nth(2)).toContainText("Suppe");

  // clear it
  await days.nth(2).getByRole("button", { name: /Skift opskrift/ }).click();
  await sheet.getByRole("button", { name: "Fjern fra planen" }).click();
  await expect(days.nth(2)).toContainText("Vælg aftensmad");
});

test("switch weeks", async ({ page }) => {
  await page.goto("/plan");
  const label = await page.getByTestId("week-label").textContent();
  const url = page.url();
  await page.getByRole("link", { name: "Næste uge" }).click();
  await expect(page.getByTestId("week-label")).not.toHaveText(label!);
  await expect(page).not.toHaveURL(url);
  await page.getByRole("link", { name: "Forrige uge" }).click();
  await expect(page.getByTestId("week-label")).toHaveText(label!);
  await expect(page).toHaveURL(url);
});

test("deleting a planned recipe warns with its dates, then clears the slot (AC-25)", async ({ page }) => {
  await page.goto("/plan");
  await planDinner(page, 0, "Lasagne");
  const planUrl = page.url();

  await page.goto("/recipes");
  await page.getByRole("link", { name: /Lasagne/ }).click();
  await page.getByRole("button", { name: "Slet opskrift" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet" }).click();
  const warning = page.getByRole("dialog");
  await expect(warning).toContainText("Opskriften er planlagt");
  await warning.getByRole("button", { name: "Slet" }).click();
  await expect(page).toHaveURL(/\/recipes$/);

  await page.goto(planUrl);
  await expect(page.locator('[data-testid^="day-"]').first()).toContainText("Vælg aftensmad");
});
