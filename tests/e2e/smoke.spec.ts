import { expect, test } from "@playwright/test";

test("loading / reaches the Danish sign-in page (AC-2a, AC-43)", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.ok()).toBe(true);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("html")).toHaveAttribute("lang", "da");
  await expect(page.getByRole("button", { name: "Log ind" })).toBeVisible();
});
