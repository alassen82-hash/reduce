# Tasks: Meal Plan & Grocery List MVP

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Prototype: [prototype-overview.png](./prototype-overview.png) / `reduce.fig`

Rules: do the tasks in order. A "Write tests" task comes before the task that implements it. The tests must fail first ("red"), then pass after the implementation task. Tick a task off only when its tests pass and `npm run lint && npm run typecheck` are clean. The app runs only on the owner's PC: nothing is deployed anywhere.

Implementation notes (deviations from the original wording, see plan.md §8): the project uses **npm** instead of pnpm (pnpm isn't installed and Node 26 ships without corepack), so read `pnpm x` as `npm run x`. Next.js 16 renamed `middleware.ts` to **`src/proxy.ts`**. E2E runs set `E2E_FAKE_IMPORT=1`, which swaps the URL fetch and Claude call for local fixtures.

## Phase 1: Project foundation
- [x] T1: Scaffold Next.js (App Router, TypeScript strict), Tailwind, pnpm, ESLint, and the `src/` layout from plan §2. Add Vitest with one trivial passing test, Playwright with one smoke test that loads `/`, and the `lint`, `typecheck`, `test:unit` and `test:e2e` scripts. Set `start` to `next start -H 127.0.0.1 -p 3000`. Add `.gitignore` entries for `data/` and `.env.local`. (setup, AC-2a)
- [x] T2: Add the GitHub Actions CI workflow on `windows-latest` that runs lint, typecheck and unit tests on PRs, plus integration and e2e jobs as placeholders. It tests only and deploys nothing. (setup)
- [x] T3: Write tests for `i18n/da.ts`: every key is a non-empty string, and a helper `t(key)` throws on unknown keys. (AC-43)
- [x] T4: Implement `i18n/da.ts` with the strings from the prototype screens, and the Theme tokens (colours from plan §0) in the Tailwind config. (AC-43)

## Phase 2: Domain logic (pure, unit-tested)
- [x] T5: Write tests for `domain/units.ts`: unit lookup and synonyms, dimensions, conversion to the base unit (including US units to metric), display unit thresholds (g/kg, ml/dl/l), and count-unit plurals ("1 dåse" / "3 dåser"; stk and fed unchanged). (AC-29, AC-30, AC-31, AC-48)
- [x] T6: Implement `domain/units.ts`. (AC-29, AC-30, AC-31, AC-48)
- [x] T7: Write tests for `domain/rounding.ts` with a boundary table: 97→100, 101→125, 1010→1100, 1.3 eggs→2, and an exact multiple stays the same. (AC-32)
- [x] T8: Implement `domain/rounding.ts`. (AC-32)
- [x] T9: Write table-driven tests for `domain/ingredient-parser.ts` with 60+ Danish lines: fractions (½, 1/2, 1,5), mixed numbers, ranges (upper bound kept and lower bound stored), each unit in plan §4.1, prep-word notes, headings ending in ":", and lines with no quantity or no parse. (AC-13, AC-14, AC-18, AC-44)
- [x] T10: Implement `domain/ingredient-parser.ts`. (AC-13, AC-14, AC-18, AC-44)
- [x] T11: Write tests for `domain/item-key.ts`: case, regular plurals, the irregular dictionary (gulerod/gulerødder, æg), lexicon-gated stripping (no false merge of "mælk"), and `rødløg` ≠ `løg`. (AC-28)
- [x] T12: Implement `domain/item-key.ts` with the irregular dictionary and the starter lexicon. (AC-28)
- [x] T13: Write tests for `domain/aisles.ts`: default lookup for common items, fallback to "Andet", and an override winning over the default. (AC-33, AC-34)
- [x] T14: Implement `domain/aisles.ts` with the default aisle dictionary. (AC-33, AC-34)
- [x] T15: Write tests for `domain/weeks.ts`: `weekStart` for all 7 possible first days, week ranges, and regrouping the same dates after the first day changes. (AC-21, AC-45)
- [x] T16: Implement `domain/weeks.ts`. (AC-21, AC-45)
- [x] T17: Write tests for `domain/grocery.ts`:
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
- [x] T18: Implement `domain/grocery.ts` (`buildGroceryList`). (AC-27, AC-29, AC-30, AC-35, AC-40, AC-47)
- [x] T19: Write tests for `domain/regenerate.ts` (manual items kept, checked state kept by `(itemKey, dimension)` or by name when unparsed) and `domain/plan-hash.ts` (stable under reordering, changes on servings, recipe edits, staples or overrides). (AC-36)
- [x] T20: Implement `domain/regenerate.ts` and `domain/plan-hash.ts`. (AC-36)

## Phase 3: Database, accounts and household
- [x] T21: Set up SQLite (`better-sqlite3`, WAL, foreign keys on) and the Drizzle schema for every table in plan §3, including `users`, `sessions`, `login_attempts` and `grocery_items.sources`. Generate the first migration, apply migrations on start, and add the `test:integration` script with a helper that creates a temporary DB file and seeds a user with a session. (setup)
- [x] T22: Write tests for accounts:
  - unit `passwords.test.ts`: argon2id hash and verify
  - integration `accounts.test.ts`: username unique regardless of case, username and password rules, only a hash stored, the same error for a wrong user or a wrong password, throttling after 5 failures in 15 minutes
  - e2e `auth.spec.ts`: a signed-out user is redirected to `/login`; sign up, then sign in from a second browser context and see the same household

  (AC-1, AC-1a, AC-1b, AC-2)
- [x] T23: Implement `server/passwords.ts`, `server/sessions.ts` (token cookie, sha256 stored, 30-day sliding expiry, sign-out), throttling, `middleware.ts`, `server/auth.ts` (`getUser`, `requireMember`), and the "Log ind" and "Opret konto" screens (the prototype changed to username and password). (AC-1, AC-1a, AC-1b, AC-2)
- [x] T24: Write integration test `reset-password.test.ts`: the script sets a new hash that verifies, deletes the user's sessions, and fails cleanly for an unknown username. (AC-1c)
- [x] T25: Implement `scripts/reset-password.ts` (`pnpm reset-password <username>`, password prompted with hidden input). (AC-1c)
- [x] T26: Write integration tests for `household.test.ts`: create (creator becomes a member and gets a code), join with a valid code, an invalid code, an already-member trying to join, and regenerate invalidating the old code. (AC-3, AC-4, AC-5, AC-6, AC-7)
- [x] T27: Implement the household repo and the `createHousehold`, `joinHousehold` and `regenerateInvite` actions (Crockford base32 code), the "Kom i gang" screen and `/join/[code]`. (AC-3, AC-4, AC-5, AC-6, AC-7)
- [x] T28: Write integration tests for `settings.test.ts`: validation of household size (>0) and week start (1..7), and the member list (display name and username) returning only this household's members. (AC-10, AC-46)
- [x] T29: Implement the `updateSettings` action and the "Indstillinger" screen: household size stepper, week-start picker, invite card with copy, share and new code, the read-only member list, and a "Log ud" button. (AC-7, AC-10, AC-46)

## Phase 4: Recipe import
- [x] T30: Write tests for `import/fetch-url.ts`: rejects non-http(s) URLs, private, loopback and link-local IPs (also after a redirect), more than 3 redirects, a timeout, a body over 5 MB, and non-HTML content. (AC-19)
- [x] T31: Implement `import/fetch-url.ts`. (AC-19)
- [x] T32: Write tests for `import/jsonld.ts` against saved HTML fixtures from 3–4 Danish recipe sites: plain JSON-LD, `@graph`, a `recipeYield` string or array, and a page with no Recipe. (AC-11)
- [x] T33: Implement `import/jsonld.ts`. (AC-11)
- [x] T34: Write tests for `import/claude-extract.ts` with a mocked `fetch` and recorded OpenRouter responses: a found recipe, `found=false`, a refusal, a cut-off answer, API errors and retries, and a missing `OPENROUTER_API_KEY`. Each maps to a `RawRecipe` or the AC-19 error. (AC-12, AC-19)
- [x] T35: Implement `import/claude-extract.ts` (OpenRouter chat completions via `fetch`, `anthropic/claude-opus-5.5`, strict JSON schema checked with Zod, effort `low`, image data URL for photos, key from `.env.local`; switched from the Anthropic SDK on 2026-12-18). (AC-12, AC-19)
- [x] T36: Write integration tests for the `importFromUrl` and `importFromPhoto` actions (fetch and Claude stubbed):
  - the JSON-LD path
  - the LLM fallback path
  - the photo path, saved to `data/photos/{householdId}/`
  - the error paths
  - nothing is saved to `recipes`
  - `/photos/...` refuses a photo from another household

  (AC-8, AC-11, AC-12, AC-19)
- [x] T37: Implement `import/import-recipe.ts`, both import actions, local photo storage and the authenticated `/photos/[...path]` route, client-side image resizing, and the "Importér opskrift" screen. (AC-11, AC-12, AC-19)
- [x] T38: Write e2e tests for `import.spec.ts` on the review form: edit the title and servings, edit, add and delete lines, the unparsed line highlighted and saveable as text, save blocked without valid servings, and cancel saving nothing. (AC-15, AC-16, AC-17, AC-18)
- [x] T39: Implement the "Gennemse opskrift" review form and the `saveRecipe` action. (AC-15, AC-16, AC-17, AC-18)
- [x] T40: Write integration tests for `recipes.test.ts`: edit a recipe, delete an unused recipe, and deleting a planned recipe returns the affected dates without confirm and clears the slots with confirm. (AC-20, AC-25)
- [x] T41: Implement the "Opskrifter" list and search, the recipe detail page with its source link or photo, and the `updateRecipe` and `deleteRecipe` actions with the confirm dialog. (AC-20, AC-25)

## Phase 5: Meal plan
- [x] T42: Write integration tests for `plan.test.ts`: assigning uses the household size as default servings, servings can be overridden, clear works, the week query returns 7 dates from the household's week start, and changing the week start keeps dinner dates. (AC-21, AC-22, AC-23, AC-24, AC-45)
- [x] T43: Implement the `setDinner` and `clearDinner` actions, the "Madplan" week screen with the previous and next week switcher, and the "Vælg aftensmad" sheet with the servings stepper. (AC-21, AC-22, AC-23, AC-24)

## Phase 6: Grocery list
- [x] T44: Write integration tests for `lists.test.ts`:
  - `generateList` creates one list per (household, start_date)
  - lines are scaled, combined and rounded, with metric display and plural units
  - staples are excluded
  - aisle overrides are applied
  - the plan hash is stored
  - regenerating keeps manual and checked items
  - past lists are listed after the week start changes

  (AC-26 to AC-36, AC-40, AC-45, AC-48)
- [x] T45: Implement the `generateList` action, the "Indkøbsliste" screen (aisle groups, progress, out-of-date banner with "Opdater", collapsed "Haves altid" section) and the `/lists` past-lists page. (AC-26 to AC-36, AC-40)
- [x] T46: Write integration tests for `list-items.test.ts`: toggle checked, add a manual item (its own line, aisle from the lookup), delete an item, `setAisle` saved and used by the next generation, `addStaple`/`removeStaple` applied on the next generation, and item sources returned. (AC-34, AC-37, AC-38, AC-39, AC-41, AC-47)
- [x] T47: Implement the item actions and the "Vare-handlinger" sheet (aisle chips, "Haves altid", "Slet", "Fra: …" sources) and the add-item field. (AC-34, AC-37, AC-38, AC-39, AC-41, AC-47)

## Phase 7: Cross-cutting checks
- [x] T48: Write integration test `isolation.test.ts`: with two seeded households, every repo function, Server Action and the photo route called as a member of A cannot read or change B's recipes, photos, plans, lists, items, staples, overrides, settings or members. Fix any leak found. (AC-8)
- [x] T49: Write e2e test `sharing.spec.ts`: member A changes the plan and checks an item, member B reloads and sees both changes. (AC-9)
- [x] T50: Write e2e test `mobile.spec.ts`: every main screen at 360×740 in Chromium and WebKit has `scrollWidth <= 360`, a desktop viewport check, and a Danish label spot check. Fix any overflow found. (AC-42, AC-43)
- [x] T51: Add `pnpm eval:import`, a manual eval with about 20 Danish recipe photos and about 10 URLs without JSON-LD that reports the line-level match rate and cost per import. It is not run in CI. (AC-11, AC-12, quality)
  - Done: `scripts/eval-import.ts` and `eval/README.md`. **Pending (owner):** the photos and URLs are your own; add them to `eval/import-cases.json`, then run `npm run eval:import` with the API key set.

## Phase 8: Running on the PC
- [x] T52: Write tests for `scripts/backup.ts`: it makes a consistent copy of a live DB (`VACUUM INTO`) that opens and has the same row counts, copies new photos, and deletes backups older than 14 days. (operations)
- [x] T53: Implement `scripts/backup.ts` (the target folder is configurable in `.env.local`). (operations)
- [x] T54: Write `scripts/install-service.ps1`. It registers the NSSM Windows service running `pnpm start` (127.0.0.1:3000) with restart on failure and start on boot, and adds a Task Scheduler job for the backup at 03:00. It is re-runnable, and `-Uninstall` removes both. Verify on the PC: reboot, and the app answers on `http://127.0.0.1:3000`. (AC-2a)
  - Done: the script parses, and refuses to run without admin rights (checked). The service runs `node next start` directly instead of `pnpm start`, and the task runs `npm run nightly` (photo clean-up, then backup). **Pending (owner):** install NSSM (`winget install NSSM.NSSM`), run the script as administrator, then reboot and check. Claude didn't run it, because it changes system services.
- [x] T55: Write `docs/running-locally.md`:
  - Node LTS, pnpm, `pnpm install && pnpm build`
  - `.env.local` (Claude API key, backup folder)
  - Tailscale on the PC and phones
  - `tailscale serve --bg --https=443 http://127.0.0.1:3000`, with Funnel off
  - the service script and the power settings (no sleep)
  - restoring from a backup
  - password reset

  Then run its manual checklist and record the result in the doc:
  - the tailnet URL works on a phone over mobile data
  - the PC's LAN IP on port 3000 doesn't answer
  - the invite code copy and photo capture work over HTTPS

  (AC-2, AC-2a)
  - Done: `docs/running-locally.md` and `.env.example`. **Pending (owner):** the manual checklist (§7 of the doc) needs your PC, Tailscale and a phone. Every row is marked "Not yet run".
- [x] T56 (low priority): Add a daily clean-up of recipe photos that no recipe references after 24 h, with an integration test. Run it from the same scheduled task as the backup. (housekeeping)

## Coverage check
| AC | Tasks |
|---|---|
| 1, 1a, 1b, 2 | T22, T23 |
| 1c | T24, T25 |
| 2a | T1, T54, T55 |
| 3–7 | T26, T27, T29 |
| 8 | T36, T48 |
| 9 | T49 |
| 10 | T28, T29 |
| 11 | T32, T33, T36, T37, T51 |
| 12 | T34–T37, T51 |
| 13–14 | T9, T10 |
| 15–18 | T9, T10 (18), T38, T39 |
| 19 | T30, T31, T34–T37 |
| 20 | T40, T41 |
| 21 | T15, T16, T42, T43 |
| 22–24 | T42, T43 |
| 25 | T40, T41 |
| 26 | T44, T45 |
| 27 | T17, T18, T44 |
| 28 | T11, T12, T44 |
| 29–31 | T5, T6, T17, T18, T44 |
| 32 | T7, T8, T44 |
| 33 | T13, T14, T44 |
| 34 | T13, T14, T46, T47 |
| 35 | T17, T18, T44 |
| 36 | T19, T20, T44, T45 |
| 37–39 | T46, T47 |
| 40 | T17, T18, T44, T45 |
| 41 | T46, T47 |
| 42 | T50 |
| 43 | T3, T4, T50 |
| 44 | T9, T10 |
| 45 | T15, T16, T42, T44 |
| 46 | T28, T29 |
| 47 | T17, T18, T46, T47 |
| 48 | T5, T6, T44 |
