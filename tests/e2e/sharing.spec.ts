import { expect, test } from "@playwright/test";
import { addRecipe, newHousehold, planDinner, uniqueName } from "./helpers";

test("two members see each other's changes (AC-9)", async ({ page, browser }) => {
  // member A sets up the household and a recipe
  await newHousehold(page, "Familien Delt");
  await addRecipe(page, "Lasagne");
  await page.goto("/settings");
  const code = (await page.getByTestId("invite-code").textContent())!.replace("-", "");

  // member B joins on another device
  const other = await browser.newContext();
  const b = await other.newPage();
  await b.goto(`/signup?next=${encodeURIComponent(`/join/${code}`)}`);
  await b.getByLabel("Navn", { exact: true }).fill("Jonas");
  await b.getByLabel("Brugernavn", { exact: true }).fill(uniqueName("jonas"));
  await b.getByLabel("Adgangskode", { exact: true }).fill("hemmelig123");
  await b.getByRole("button", { name: "Opret konto" }).click();
  await b.getByRole("button", { name: "Tilslut" }).click();
  await expect(b).toHaveURL(/\/plan/);

  // A plans a dinner and makes the list; B sees both
  await page.goto("/plan");
  await planDinner(page, 0, "Lasagne");
  await page.getByRole("button", { name: "Lav indkøbsliste" }).click();
  await expect(page).toHaveURL(/\/list\//);

  await b.goto("/plan");
  await expect(b.locator('[data-testid^="day-"]').first()).toContainText("Lasagne");

  // A checks an item; B reloads and sees it checked
  const loeg = page.getByTestId("list-item").filter({ hasText: "Løg" });
  await loeg.getByRole("checkbox").click();
  await expect(loeg.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");

  await b.goto("/list");
  await expect(b.getByTestId("list-item").filter({ hasText: "Løg" }).getByRole("checkbox")).toHaveAttribute("aria-checked", "true");

  // and the other way round: B adds an item, A reloads
  await b.getByLabel("Tilføj", { exact: true }).fill("kaffe");
  await b.getByRole("button", { name: "Tilføj", exact: true }).click();
  await expect(b.getByTestId("list-item").filter({ hasText: "Kaffe" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("list-item").filter({ hasText: "Kaffe" })).toBeVisible();
  await other.close();
});
