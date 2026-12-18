import { expect, test, type Page } from "@playwright/test";
import { addRecipe, newHousehold, planDinner } from "./helpers";

// Fake recipe lines: 500 g hakket oksekød, 2 løg (hakket), 1 dåse hakkede tomater, "Til saucen:", 5 dl mælk, 12 lasagneplader (4 pers.)
const item = (page: Page, name: string) => page.getByTestId("list-item").filter({ hasText: name });
const section = (page: Page, title: string) => page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test.beforeEach(async ({ page }) => {
  await newHousehold(page);
  await addRecipe(page, "Lasagne");
  await addRecipe(page, "Suppe");
  await page.goto("/plan");
  await planDinner(page, 0, "Lasagne");
  await planDinner(page, 1, "Suppe");
  await page.getByRole("button", { name: "Lav indkøbsliste" }).click();
  await expect(page).toHaveURL(/\/list\/\d{4}-\d{2}-\d{2}$/);
});

test("generated list: combined, scaled, grouped by aisle (AC-26 – AC-35, AC-48)", async ({ page }) => {
  // 2 × (4 pers. recipe at 2 pers.) = the recipe's amounts once
  await expect(item(page, "Hakket oksekød")).toContainText("500 g");
  await expect(item(page, "Løg")).toContainText("2 stk");
  await expect(item(page, "Hakkede tomater")).toContainText("1 dåse");
  await expect(item(page, "Mælk")).toContainText("5 dl");
  await expect(section(page, "Frugt & grønt")).toContainText("Løg");
  await expect(section(page, "Kød & fisk")).toContainText("Hakket oksekød");
  await expect(section(page, "Andet").getByTestId("list-item").filter({ hasText: "Til saucen:" })).toHaveCount(2);
  await expect(page.getByTestId("list-progress")).toHaveText(/^0 af \d+$/);
});

test("check items, add a manual item, and it is saved (AC-37, AC-38)", async ({ page }) => {
  await item(page, "Løg").getByRole("checkbox").click();
  await expect(item(page, "Løg").getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("list-progress")).toHaveText(/^1 af/);

  await page.getByLabel("Tilføj", { exact: true }).fill("køkkenrulle");
  await page.getByRole("button", { name: "Tilføj", exact: true }).click();
  await expect(item(page, "Køkkenrulle")).toContainText("Tilføjet manuelt");

  await page.reload();
  await expect(item(page, "Løg").getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await expect(item(page, "Køkkenrulle")).toBeVisible();
});

test("item sheet: sources, aisle, staple, delete (AC-34, AC-39, AC-40, AC-41, AC-47)", async ({ page }) => {
  // sources and aisle
  await item(page, "Løg").getByRole("button", { name: /Afdeling/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("Fra: Lasagne, Suppe");
  await sheet.getByRole("radio", { name: "Kolonial" }).click();
  await expect(sheet.getByRole("radio", { name: "Kolonial" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(section(page, "Kolonial")).toContainText("Løg");
  await expect(page.getByText("Madplanen er ændret")).toHaveCount(0);

  // staple: moves to the collapsed section, can be added back
  await item(page, "Mælk").getByRole("button", { name: /Afdeling/ }).click();
  await sheet.getByRole("button", { name: /Haves altid/ }).click();
  await expect(item(page, "Mælk")).toHaveCount(0);
  const staples = page.getByRole("button", { name: /Haves altid \(1\)/ });
  await expect(staples).toHaveAttribute("aria-expanded", "false");
  await staples.click();
  await page.getByTestId("staple-item").filter({ hasText: "Mælk" }).getByRole("button", { name: "Tilføj til listen" }).click();
  await expect(item(page, "Mælk")).toBeVisible();

  // delete
  await item(page, "Hakkede tomater").getByRole("button", { name: /Afdeling/ }).click();
  await sheet.getByRole("button", { name: "Slet fra listen" }).click();
  await expect(item(page, "Hakkede tomater")).toHaveCount(0);
});

test("plan change marks the list out of date; Opdater keeps checked and manual items (AC-36)", async ({ page }) => {
  const listUrl = page.url();
  await item(page, "Løg").getByRole("checkbox").click();
  await expect(item(page, "Løg").getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Tilføj", { exact: true }).fill("2 l juice");
  await page.getByRole("button", { name: "Tilføj", exact: true }).click();
  await expect(item(page, "Juice")).toContainText("2 l");

  await page.goto("/plan");
  await planDinner(page, 2, "Lasagne");
  await page.getByRole("link", { name: "Vis indkøbsliste" }).click();
  await expect(page.getByText("Madplanen er ændret, siden listen blev lavet.")).toBeVisible();
  await page.getByRole("button", { name: "Opdater" }).click();
  await expect(page.getByText("Madplanen er ændret")).toHaveCount(0);
  await expect(page).toHaveURL(listUrl);
  await expect(item(page, "Løg")).toContainText("3 stk");
  await expect(item(page, "Løg").getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await expect(item(page, "Juice")).toBeVisible();
});

test("past lists are listed and viewable (AC-26)", async ({ page }) => {
  await page.getByRole("link", { name: "Tidligere lister" }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await page.getByRole("link", { name: /Uge \d+/ }).first().click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(item(page, "Løg")).toBeVisible();
});
