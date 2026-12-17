# Tasks: Meal Plan & Grocery List MVP

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Prototype: [prototype-overview.png](./prototype-overview.png)

Rules: do the tasks in order. A "Write tests" task comes before the task that implements it. The tests must fail first ("red"), then pass after the implementation task. Tick a task off only when its tests pass and `pnpm lint && pnpm typecheck` are clean.

## Phase 1: Project foundation
- [ ] T1: Scaffold Next.js (App Router, TypeScript strict), Tailwind, pnpm, ESLint, and the `src/` layout from plan §2. Add Vitest with one trivial passing test, Playwright with one smoke test that loads `/`, and the `lint`, `typecheck`, `test:unit` and `test:e2e` scripts. (setup)
- [ ] T2: Add the GitHub Actions CI workflow that runs lint, typecheck and unit tests on PRs, plus integration and e2e jobs as placeholders. (setup)
- [ ] T3: Write tests for `i18n/da.ts`: every key is a non-empty string, and a helper `t(key)` throws on unknown keys. (AC-43)
- [ ] T4: Implement `i18n/da.ts` with the strings from the prototype screens, and the Theme tokens (colours from plan §0) in the Tailwind config. (AC-43)

## Phase 2: Domain logic (pure, unit-tested)
- [ ] T5: Write tests for `domain/units.ts`: unit lookup and synonyms, dimensions, conversion to the base unit (including US units to metric), display unit thresholds (g/kg, ml/dl/l), and count-unit plurals ("1 dåse" / "3 dåser"; stk and fed unchanged). (AC-29, AC-30, AC-31, AC-48)
- [ ] T6: Implement `domain/units.ts`. (AC-29, AC-30, AC-31, AC-48)
- [ ] T7: Write tests for `domain/rounding.ts` with a boundary table: 97→100, 101→125, 1010→1100, 1.3 eggs→2, and an exact multiple stays the same. (AC-32)
- [ ] T8: Implement `domain/rounding.ts`. (AC-32)
- [ ] T9: Write table-driven tests for `domain/ingredient-parser.ts` with 60+ Danish lines: fractions (½, 1/2, 1,5), mixed numbers, ranges (upper bound kept and lower bound stored), each unit in plan §4.1, prep-word notes, headings ending in ":", and lines with no quantity or no parse. (AC-13, AC-14, AC-18, AC-44)
- [ ] T10: Implement `domain/ingredient-parser.ts`. (AC-13, AC-14, AC-18, AC-44)
- [ ] T11: Write tests for `domain/item-key.ts`: case, regular plurals, the irregular dictionary (gulerod/gulerødder, æg), lexicon-gated stripping (no false merge of "mælk"), and `rødløg` ≠ `løg`. (AC-28)
- [ ] T12: Implement `domain/item-key.ts` with the irregular dictionary and the starter lexicon. (AC-28)
- [ ] T13: Write tests for `domain/aisles.ts`: default lookup for common items, fallback to "Andet", and an override winning over the default. (AC-33, AC-34)
- [ ] T14: Implement `domain/aisles.ts` with the default aisle dictionary. (AC-33, AC-34)
- [ ] T15: Write tests for `domain/weeks.ts`: `weekStart` for all 7 possible first days, week ranges, and regrouping the same dates after the first day changes. (AC-21, AC-45)
- [ ] T16: Implement `domain/weeks.ts`. (AC-21, AC-45)
- [ ] T17: Write tests for `domain/grocery.ts`:
  - scaling factor
  - same-dimension summing (g + kg, dl + spsk)
  - separate lines across dimensions (g vs dl, stk vs fed)
  - the same recipe on two nights
  - unparsed lines kept verbatim under "Andet"
  - staples excluded and collected into their own section
  - mixed quantity and no-quantity lines ("+ efter smag")
  - recipe sources per line
  - aisle sort order

  (AC-27, AC-29, AC-30, AC-35, AC-40, AC-47)
- [ ] T18: Implement `domain/grocery.ts` (`buildGroceryList`). (AC-27, AC-29, AC-30, AC-35, AC-40, AC-47)
- [ ] T19: Write tests for `domain/regenerate.ts` (manual items kept, checked state kept by `(itemKey, dimension)` or by name when unparsed) and `domain/plan-hash.ts` (stable under reordering, changes on servings, recipe edits, staples or overrides). (AC-36)
- [ ] T20: Implement `domain/regenerate.ts` and `domain/plan-hash.ts`. (AC-36)

## Phase 3: Database, auth and household
- [ ] T21: Set up local Supabase (`supabase start`) and the Drizzle schema for every table in plan §3, including `grocery_items.sources`. Generate the first migration and add the `test:integration` script with a helper that resets and seeds the DB and fakes a signed-in user. (setup)
- [ ] T22: Write tests: e2e `auth.spec.ts` (a signed-out user is redirected to `/login`; the same user in a second browser context sees the same household), and an integration test that `requireMember()` sends users with no household to `/onboarding`. (AC-1, AC-2)
- [ ] T23: Implement Supabase magic-link sign-in: `/login`, `/auth/callback`, `middleware.ts`, `server/auth.ts` (`getUser`, `requireMember`), and the test-only session seeding route. Build the "Log ind" screen from the prototype. (AC-1, AC-2)
- [ ] T24: Write integration tests for `household.test.ts`: create (creator becomes a member and gets a code), join with a valid code, an invalid code, an already-member trying to join, and regenerate invalidating the old code. (AC-3, AC-4, AC-5, AC-6, AC-7)
- [ ] T25: Implement the household repo and the `createHousehold`, `joinHousehold` and `regenerateInvite` actions (Crockford base32 code), the "Kom i gang" screen and `/join/[code]`. (AC-3, AC-4, AC-5, AC-6, AC-7)
- [ ] T26: Write integration tests for `settings.test.ts`: validation of household size (>0) and week start (1..7), and the member list returning only this household's members. (AC-10, AC-46)
- [ ] T27: Implement the `updateSettings` action and the "Indstillinger" screen: household size stepper, week-start picker, invite card with copy, share and new code, and the read-only member list. (AC-7, AC-10, AC-46)

## Phase 4: Recipe import
- [ ] T28: Write tests for `import/fetch-url.ts`: rejects non-http(s) URLs, private, loopback and link-local IPs (also after a redirect), more than 3 redirects, a timeout, a body over 5 MB, and non-HTML content. (AC-19)
- [ ] T29: Implement `import/fetch-url.ts`. (AC-19)
- [ ] T30: Write tests for `import/jsonld.ts` against saved HTML fixtures from 3–4 Danish recipe sites: plain JSON-LD, `@graph`, a `recipeYield` string or array, and a page with no Recipe. (AC-11)
- [ ] T31: Implement `import/jsonld.ts`. (AC-11)
- [ ] T32: Write tests for `import/claude-extract.ts` with a mocked SDK client and recorded responses: a found recipe, `found=false`, a refusal `stop_reason`, and an API error. Each maps to a `RawRecipe` or the AC-19 error. (AC-12, AC-19)
- [ ] T33: Implement `import/claude-extract.ts` (`@anthropic-ai/sdk`, `claude-opus-5-5`, `messages.parse` with a Zod schema, effort `low`, server-side fallbacks, image block for photos). (AC-12, AC-19)
- [ ] T34: Write integration tests for the `importFromUrl` and `importFromPhoto` actions (fetch and Claude stubbed): the JSON-LD path, the LLM fallback path, the photo path with the storage upload, the error paths, and that nothing is saved to `recipes`. (AC-11, AC-12, AC-19)
- [ ] T35: Implement `import/import-recipe.ts`, both import actions, client-side image resizing, and the "Importér opskrift" screen. (AC-11, AC-12, AC-19)
- [ ] T36: Write e2e tests for `import.spec.ts` on the review form: edit the title and servings, edit, add and delete lines, the unparsed line highlighted and saveable as text, save blocked without valid servings, and cancel saving nothing. (AC-15, AC-16, AC-17, AC-18)
- [ ] T37: Implement the "Gennemse opskrift" review form and the `saveRecipe` action. (AC-15, AC-16, AC-17, AC-18)
- [ ] T38: Write integration tests for `recipes.test.ts`: edit a recipe, delete an unused recipe, and deleting a planned recipe returns the affected dates without confirm and clears the slots with confirm. (AC-20, AC-25)
- [ ] T39: Implement the "Opskrifter" list and search, the recipe detail page with its source link or photo, and the `updateRecipe` and `deleteRecipe` actions with the confirm dialog. (AC-20, AC-25)

## Phase 5: Meal plan
- [ ] T40: Write integration tests for `plan.test.ts`: assigning uses the household size as default servings, servings can be overridden, clear works, the week query returns 7 dates from the household's week start, and changing the week start keeps dinner dates. (AC-21, AC-22, AC-23, AC-24, AC-45)
- [ ] T41: Implement the `setDinner` and `clearDinner` actions, the "Madplan" week screen with the previous and next week switcher, and the "Vælg aftensmad" sheet with the servings stepper. (AC-21, AC-22, AC-23, AC-24)

## Phase 6: Grocery list
- [ ] T42: Write integration tests for `lists.test.ts`:
  - `generateList` creates one list per (household, start_date)
  - lines are scaled, combined and rounded, with metric display and plural units
  - staples are excluded
  - aisle overrides are applied
  - the plan hash is stored
  - regenerating keeps manual and checked items
  - past lists are listed after the week start changes

  (AC-26 to AC-36, AC-40, AC-45, AC-48)
- [ ] T43: Implement the `generateList` action, the "Indkøbsliste" screen (aisle groups, progress, out-of-date banner with "Opdater", collapsed "Haves altid" section) and the `/lists` past-lists page. (AC-26 to AC-36, AC-40)
- [ ] T44: Write integration tests for `list-items.test.ts`: toggle checked, add a manual item (its own line, aisle from the lookup), delete an item, `setAisle` saved and used by the next generation, `addStaple`/`removeStaple` applied on the next generation, and item sources returned. (AC-34, AC-37, AC-38, AC-39, AC-41, AC-47)
- [ ] T45: Implement the item actions and the "Vare-handlinger" sheet (aisle chips, "Haves altid", "Slet", "Fra: …" sources) and the add-item field. (AC-34, AC-37, AC-38, AC-39, AC-41, AC-47)

## Phase 7: Cross-cutting checks and hardening
- [ ] T46: Write integration test `isolation.test.ts`: with two seeded households, every repo function and Server Action called as a member of A cannot read or change B's recipes, plans, lists, items, staples, overrides, settings or members. Fix any leak found. (AC-8)
- [ ] T47: Write e2e test `sharing.spec.ts`: member A changes the plan and checks an item, member B reloads and sees both changes. (AC-9)
- [ ] T48: Write e2e test `mobile.spec.ts`: every main screen at 360×740 in Chromium and WebKit has `scrollWidth <= 360`, a desktop viewport check, and a Danish label spot check. Fix any overflow found. (AC-42, AC-43)
- [ ] T49: Add `pnpm eval:import`, a manual eval with about 20 Danish recipe photos and about 10 URLs without JSON-LD that reports the line-level match rate and cost per import. It is not run in CI. (AC-11, AC-12, quality)
- [ ] T50 (low priority): Add a daily clean-up of recipe photos that no recipe references after 24 h, with an integration test. (housekeeping)

## Coverage check
| AC | Tasks |
|---|---|
| 1–2 | T22, T23 |
| 3–7 | T24, T25, T27 |
| 8 | T46 |
| 9 | T47 |
| 10 | T26, T27 |
| 11 | T30, T31, T34, T35, T49 |
| 12 | T32–T35, T49 |
| 13–14 | T9, T10 |
| 15–18 | T9, T10 (18), T36, T37 |
| 19 | T28, T29, T32–T35 |
| 20 | T38, T39 |
| 21 | T15, T16, T40, T41 |
| 22–24 | T40, T41 |
| 25 | T38, T39 |
| 26 | T42, T43 |
| 27 | T17, T18, T42 |
| 28 | T11, T12, T42 |
| 29–31 | T5, T6, T17, T18, T42 |
| 32 | T7, T8, T42 |
| 33 | T13, T14, T42 |
| 34 | T13, T14, T44, T45 |
| 35 | T17, T18, T42 |
| 36 | T19, T20, T42, T43 |
| 37–39 | T44, T45 |
| 40 | T17, T18, T42, T43 |
| 41 | T44, T45 |
| 42 | T48 |
| 43 | T3, T4, T48 |
| 44 | T9, T10 |
| 45 | T15, T16, T40, T42 |
| 46 | T26, T27 |
| 47 | T17, T18, T44, T45 |
| 48 | T5, T6, T42 |
