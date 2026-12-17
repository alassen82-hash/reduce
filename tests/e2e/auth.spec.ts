import { expect, test } from "@playwright/test";
import { logIn, newHousehold, uniqueName } from "./helpers";

test("signed-out users are sent to the sign-in page (AC-1)", async ({ page }) => {
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/login\?next=%2Fplan/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Log ind" })).toBeVisible();
});

test("sign up, create a household, and see it from a second device (AC-1a, AC-2, AC-3)", async ({ page, browser }) => {
  const household = uniqueName("Familien ");
  const { username, password } = await newHousehold(page, household);
  await expect(page.getByTestId("household-name")).toHaveText(household);

  const other = await browser.newContext();
  const phone = await other.newPage();
  await logIn(phone, username, password);
  await expect(phone).toHaveURL(/\/plan/);
  await expect(phone.getByTestId("household-name")).toHaveText(household);
  await other.close();
});

test("wrong password shows one generic message (AC-1b)", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Brugernavn", { exact: true }).fill("findes-ikke");
  await page.getByLabel("Adgangskode", { exact: true }).fill("forkert123");
  await page.getByRole("button", { name: "Log ind" }).click();
  await expect(page.getByText("Forkert brugernavn eller adgangskode")).toBeVisible();
});

test("invite link: a new member joins the household (AC-4, AC-46)", async ({ page, browser }) => {
  const household = uniqueName("Familien ");
  await newHousehold(page, household);
  await page.goto("/settings");
  const code = (await page.getByTestId("invite-code").textContent())!.replace("-", "");

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(`/join/${code}`);
  await expect(p2).toHaveURL(/\/login\?next=%2Fjoin/);
  await p2.getByRole("link", { name: "Opret konto" }).click();
  await p2.getByLabel("Navn", { exact: true }).fill("Jonas Test");
  await p2.getByLabel("Brugernavn", { exact: true }).fill(uniqueName("jonas"));
  await p2.getByLabel("Adgangskode", { exact: true }).fill("hemmelig123");
  await p2.getByRole("button", { name: "Opret konto" }).click();
  await expect(p2).toHaveURL(new RegExp(`/join/${code}`));
  await p2.getByRole("button", { name: "Tilslut" }).click();
  await expect(p2).toHaveURL(/\/plan/);
  await expect(p2.getByTestId("household-name")).toHaveText(household);

  await page.reload();
  await expect(page.getByText("Jonas Test")).toBeVisible();
  await other.close();
});

test("an invalid code is refused (AC-5)", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Navn", { exact: true }).fill("Ida");
  await page.getByLabel("Brugernavn", { exact: true }).fill(uniqueName("ida"));
  await page.getByLabel("Adgangskode", { exact: true }).fill("hemmelig123");
  await page.getByRole("button", { name: "Opret konto" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Invitér").fill("ZZZZ-ZZZZ");
  await page.getByRole("button", { name: "Tilslut" }).click();
  await expect(page.getByText("Koden er ugyldig eller er blevet udskiftet.")).toBeVisible();
});

test("sign out", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: /Log ud/ }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/login/);
});
