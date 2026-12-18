// AC-42, AC-43: every main screen fits a 360 px phone without horizontal
// scrolling (Chromium and WebKit), works on desktop, and is in Danish.
import { expect, test, type Page } from "@playwright/test";
import { addRecipe, newHousehold, planDinner } from "./helpers";

async function noHorizontalScroll(page: Page, screen: string) {
  await page.waitForLoadState("networkidle");
  // globals.css sets body { overflow-x: hidden } as a safety net; lift it so real overflow is measured
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    document.body.style.overflowX = "visible";
    document.documentElement.style.overflowX = "visible";
    const result = { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
    document.body.style.overflowX = "";
    document.documentElement.style.overflowX = "";
    return result;
  });
  expect(scrollWidth, `${screen}: page is ${scrollWidth}px wide in a ${clientWidth}px viewport`).toBeLessThanOrEqual(clientWidth);
}

test("every screen fits the viewport and is in Danish", async ({ page }) => {
  await page.goto("/login");
  await noHorizontalScroll(page, "login");
  await expect(page.getByRole("button", { name: "Log ind" })).toBeVisible();
  await page.goto("/signup");
  await noHorizontalScroll(page, "signup");

  // a long household name and recipe title must wrap or truncate, not overflow
  await newHousehold(page, "Familien Holm-Rasmussen-Kristensen og venner");
  await addRecipe(page, "Langtidsstegt svinekam med sprød svær, rødkål, brunede kartofler og sovs");
  await page.goto("/settings");
  await noHorizontalScroll(page, "settings");
  await expect(page.getByRole("heading", { name: "Indstillinger" })).toBeVisible();

  await page.goto("/recipes");
  await noHorizontalScroll(page, "recipes");
  await expect(page.getByRole("link", { name: "Importér" })).toBeVisible();
  await page.getByRole("link", { name: /Langtidsstegt/ }).click();
  await noHorizontalScroll(page, "recipe detail");

  await page.goto("/recipes/import");
  await noHorizontalScroll(page, "import");
  await page.getByLabel("Link til opskriften").fill("https://www.example-opskrifter.test/opskrift/meget-lang-sti/til-en-opskrift-med-et-langt-navn");
  await page.getByRole("button", { name: "Hent opskrift" }).click();
  await expect(page.getByRole("heading", { name: "Gennemse opskrift" })).toBeVisible();
  await noHorizontalScroll(page, "review");

  await page.goto("/plan");
  await noHorizontalScroll(page, "plan");
  await expect(page.getByRole("heading", { name: "Madplan" })).toBeVisible();
  await planDinner(page, 0, "Langtidsstegt");
  await page.locator('[data-testid^="day-"]').nth(1).getByRole("button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await noHorizontalScroll(page, "recipe picker");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Lav indkøbsliste" }).click();
  await expect(page).toHaveURL(/\/list\//);
  await noHorizontalScroll(page, "list");
  await expect(page.getByRole("heading", { name: "Indkøbsliste" })).toBeVisible();
  await page.getByTestId("list-item").first().getByRole("button", { name: /Afdeling/ }).click();
  await noHorizontalScroll(page, "item sheet");
  await page.keyboard.press("Escape");

  await page.goto("/lists");
  await noHorizontalScroll(page, "past lists");

  // bottom navigation labels are Danish
  for (const label of ["Plan", "Liste", "Opskrifter", "Indstillinger"]) {
    await expect(page.getByRole("navigation", { name: "Hovedmenu" }).getByRole("link", { name: label })).toBeVisible();
  }
});
