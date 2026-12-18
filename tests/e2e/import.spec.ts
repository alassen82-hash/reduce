import { expect, test, type Page } from "@playwright/test";
import { newHousehold } from "./helpers";

// E2E_FAKE_IMPORT=1: any URL returns a JSON-LD lasagne whose 4th line ("Til saucen:") can't be parsed.
async function importUrl(page: Page, url = "https://mad.test/lasagne") {
  await page.goto("/recipes/import");
  await page.getByLabel("Link til opskriften").fill(url);
  await page.getByRole("button", { name: "Hent opskrift" }).click();
}

// a tiny valid JPEG
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await newHousehold(page);
});

test("URL import → review → edit → save (AC-11, AC-15, AC-16, AC-18)", async ({ page }) => {
  await importUrl(page);
  await expect(page.getByRole("heading", { name: "Gennemse opskrift" })).toBeVisible();
  await expect(page.getByLabel("Titel")).toHaveValue("Lasagne med oksekød");
  await expect(page.getByLabel("Antal pers.")).toHaveValue("4");
  await expect(page.getByTestId("review-line")).toHaveCount(6);

  // the unparsed line is highlighted and counted (AC-18)
  await expect(page.getByText("1 skal tjekkes")).toBeVisible();
  const unparsed = page.locator('[data-unparsed="true"]');
  await expect(unparsed).toHaveCount(1);
  await expect(unparsed.getByRole("textbox")).toHaveValue("Til saucen:");

  // edit title and servings, edit one line, delete one, add one
  await page.getByLabel("Titel").fill("Lasagne (fredag)");
  await page.getByLabel("Antal pers.").fill("6");
  await page.getByLabel("Mængde 1").fill("600");
  await page.getByLabel("Fjern linje 6").click(); // lasagneplader
  await page.getByRole("button", { name: "Tilføj ingrediens" }).click();
  const added = page.getByLabel("Ingredienslinje 6");
  await added.fill("2 dl fløde");
  await added.blur();
  await expect(page.getByLabel("Ingrediens 6")).toHaveValue("fløde"); // re-parsed into fields

  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Lasagne (fredag)" })).toBeVisible();
  await expect(page.getByText("6 pers.")).toBeVisible();
  await expect(page.getByText("600 g hakket oksekød")).toBeVisible();
  await expect(page.getByText("Til saucen:")).toBeVisible(); // saved as text
  await expect(page.getByText("2 dl fløde")).toBeVisible();
  await expect(page.getByText("lasagneplader")).toHaveCount(0);
  await expect(page.getByText(/Kilde: mad\.test\/lasagne/)).toBeVisible();
});

test("an unparsed line can be fixed in place (AC-18)", async ({ page }) => {
  await importUrl(page);
  // find the box by label: once the text parses, the "unparsed" marker goes away
  await expect(page.locator('[data-unparsed="true"]').getByRole("textbox")).toHaveAccessibleName("Ingredienslinje 4");
  const box = page.getByLabel("Ingredienslinje 4");
  await box.fill("1 spsk smør");
  await box.blur();
  await expect(page.locator('[data-unparsed="true"]')).toHaveCount(0);
  await expect(page.getByText("skal tjekkes")).toHaveCount(0);
});

test("photo import without servings blocks saving until servings are entered (AC-12, AC-17)", async ({ page }) => {
  await page.goto("/recipes/import");
  await page.getByTestId("photo-file").setInputFiles({ name: "kogebog.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByLabel("Titel")).toHaveValue("Boller i karry");
  await expect(page.getByText("Fra foto")).toBeVisible();
  await expect(page.getByLabel("Antal pers.")).toHaveValue("");

  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page.getByText("Skriv antal personer (et helt tal over 0).")).toBeVisible();
  await expect(page).toHaveURL(/\/recipes\/import$/);
  await page.getByLabel("Antal pers.").fill("0");
  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page).toHaveURL(/\/recipes\/import$/);

  await page.getByLabel("Antal pers.").fill("4");
  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page.getByRole("heading", { name: "Boller i karry" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Foto" })).toBeVisible();
});

test("cancel saves nothing (AC-15)", async ({ page }) => {
  await importUrl(page);
  await page.getByRole("button", { name: "Annullér" }).click();
  await expect(page.getByRole("button", { name: "Hent opskrift" })).toBeVisible();
  await page.goto("/recipes");
  await expect(page.getByText("Ingen opskrifter endnu.")).toBeVisible();
});

test("import errors are shown and nothing is saved (AC-19)", async ({ page }) => {
  await importUrl(page, "https://mad.test/ingen-opskrift");
  await expect(page.getByText("Ingen opskrift fundet")).toBeVisible();
  await importUrl(page, "https://mad.test/fejl");
  await expect(page.getByText("Linket kunne ikke hentes")).toBeVisible();
  await page.goto("/recipes");
  await expect(page.getByText("Ingen opskrifter endnu.")).toBeVisible();
});

test("a page without JSON-LD goes through extraction (AC-11)", async ({ page }) => {
  await importUrl(page, "https://mad.test/uden-jsonld");
  await expect(page.getByLabel("Titel")).toHaveValue("Bedstemors frikadeller");
});

test("edit and delete a saved recipe (AC-20, AC-25)", async ({ page }) => {
  await importUrl(page);
  await page.getByRole("button", { name: "Gem opskrift" }).click();
  await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);

  await page.getByRole("link", { name: "Redigér" }).click();
  await expect(page.getByRole("heading", { name: "Redigér opskrift" })).toBeVisible();
  await page.getByLabel("Titel").fill("Mormors lasagne");
  await page.getByRole("button", { name: "Gem", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mormors lasagne" })).toBeVisible();
  await expect(page.getByText(/Kilde: mad\.test\/lasagne/)).toBeVisible();

  await page.goto("/recipes");
  await page.getByLabel("Søg").fill("mormor");
  await page.getByLabel("Søg").press("Enter");
  await page.getByRole("link", { name: /Mormors lasagne/ }).click();

  await page.getByRole("button", { name: "Slet opskrift" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Slet" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByText("Ingen opskrifter endnu.")).toBeVisible();
});
