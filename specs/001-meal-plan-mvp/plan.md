# Plan: Meal Plan & Grocery List MVP

Spec: [spec.md](./spec.md). The repo starts empty (only `readme.md`), so this plan picks the stack as well as the design.

## 0. UI prototype (done first)
Before any code, a clickable-looking mock of the main screens was built in OpenPencil with mocked Danish data. A snapshot is in [prototype-overview.png](./prototype-overview.png). The screens are:
- Log ind
- Kom i gang (create or join a household, with an invalid-code error)
- Madplan (week 51, 7 dinner slots, one empty)
- Vælg aftensmad sheet (recipe picker and servings stepper)
- Indkøbsliste (aisles, checked items, out-of-date banner, manual and unparsed items, mixed g/dl butter, collapsed staples)
- Vare-handlinger sheet (change aisle, mark as staple, delete)
- Opskrifter
- Importér opskrift (link or photo, with the no-recipe-found error)
- Gennemse opskrift (editable lines, highlighted unparsed line)
- Indstillinger (household size, week start, invite code, members)

The UI built in §4.11 should follow these screens and the `Theme` colour tokens defined there (Page, Surface, Ink, Muted, Line, Primary, PrimarySoft, Accent, AccentSoft, Danger).

## 1. Stack

| Concern | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Web framework | Next.js (App Router), React Server Components and Server Actions, mobile-first UI |
| Styling | Tailwind CSS |
| Database | PostgreSQL, hosted on Supabase |
| ORM / migrations | Drizzle ORM and drizzle-kit (SQL migrations checked into `db/migrations/`) |
| Auth | Supabase Auth with email magic link (personal accounts, AC-1/AC-2) |
| Photo storage | Supabase Storage, in a private bucket `recipe-photos` |
| Recipe extraction (photo and unstructured pages) | Claude API through `@anthropic-ai/sdk`, model `claude-opus-5-5`, with structured outputs and image input |
| Validation | Zod (form input, Server Action input, and LLM output schema) |
| Hosting | Vercel (app) and Supabase (DB, auth, storage). Both have free tiers for the MVP |
| Tests | Vitest (unit and integration), Playwright (e2e and the mobile viewport) |
| Package manager | pnpm |

## 2. Architecture

```
Browser (phone / desktop)
   │  Server Components (reads) + Server Actions (writes)
   ▼
Next.js app (Vercel)
   ├── app/            routes & UI (Danish copy)
   ├── server/         auth guard, data access, use-cases
   ├── domain/         PURE logic – no I/O (parser, units, aggregation, rounding)
   └── import/         URL fetch + JSON-LD, Claude extraction
   │
   ├──► Supabase Postgres (via Drizzle, server-only)
   ├──► Supabase Auth (magic link session cookie)
   ├──► Supabase Storage (recipe photos)
   └──► Claude API (photo / unstructured-page extraction)
```

**Core idea:** all the hard rules (parsing Danish ingredients, converting units, scaling, rounding, matching names, deciding aisles and staples) live in `src/domain/` as pure functions. They need no database or network, so most acceptance criteria can be tested with fast unit tests. The LLM only turns a photo or messy page into raw text: title, servings, and raw ingredient lines. Every raw line, whatever its source, then goes through the same deterministic parser.

### Directory layout (to be created)

```
src/
  app/
    (auth)/login/page.tsx                 magic-link sign-in
    auth/callback/route.ts                Supabase auth callback
    join/[code]/page.tsx                  invite acceptance (AC-4..6)
    onboarding/page.tsx                   create household (AC-3)
    (app)/layout.tsx                      requires member; bottom nav
    (app)/plan/[weekStart]/page.tsx       7 dinner slots (AC-21..24)
    (app)/list/[weekStart]/page.tsx       grocery list (AC-26..41)
    (app)/lists/page.tsx                  past lists (AC-26)
    (app)/recipes/page.tsx                recipe index
    (app)/recipes/import/page.tsx         URL / photo import + review form (AC-11..19)
    (app)/recipes/[id]/page.tsx           view/edit/delete (AC-20, AC-25)
    (app)/settings/page.tsx               household size, week start, invite (AC-7, AC-10)
  server/
    auth.ts                               getUser(), requireMember() → { userId, householdId }
    db/schema.ts                          Drizzle schema
    db/client.ts
    repos/*.ts                            data access; every query takes householdId
    actions/*.ts                          Server Actions (zod-validated)
  domain/
    ingredient-parser.ts                  raw Danish line → ParsedLine (AC-13, 14, 18, 44)
    units.ts                              unit table, dimensions, to/from base (AC-29..31)
    rounding.ts                           friendly round-up (AC-32)
    item-key.ts                           name normalisation / plural matching (AC-28)
    aisles.ts                             default aisle dictionary + override lookup (AC-33, 34)
    grocery.ts                            buildGroceryList(plan, recipes, staples, overrides) (AC-27..35, 40)
    regenerate.ts                         merge new list with old: keep manual + checked (AC-36)
    weeks.ts                              weekStart(date, firstDay), week ranges (AC-21, 45)
    plan-hash.ts                          staleness fingerprint (AC-36)
  import/
    fetch-url.ts                          safe fetch (SSRF guard, timeout, size cap)
    jsonld.ts                             schema.org Recipe extraction
    claude-extract.ts                     photo / page-text → RawRecipe via Claude
    import-recipe.ts                      orchestrates → RawRecipe → parsed draft
  i18n/da.ts                              all UI strings (AC-43)
tests/
  unit/        (Vitest, domain/ and import/ with fixtures)
  integration/ (Vitest + local Postgres)
  e2e/         (Playwright)
  fixtures/    (HTML pages, photos, recorded Claude responses)
```

## 3. Data model

All tables have `id uuid pk default gen_random_uuid()` and `created_at timestamptz` unless noted.

```
households
  name            text not null
  household_size  int  not null default 2  check (>0)          -- AC-10, AC-22
  week_start      smallint not null default 1 check (1..7)     -- ISO weekday, 1=Mon (AC-10)
  invite_code     text not null unique                         -- AC-7

members                                   -- one row per user; PK enforces one household (AC-6)
  user_id         uuid pk references auth.users
  household_id    uuid not null references households
  display_name    text

recipes
  household_id    uuid not null references households
  title           text not null
  servings        int  not null check (>0)                     -- AC-17
  source_url      text null
  source_photo    text null       -- storage path
  created_by      uuid references auth.users
  updated_at      timestamptz

recipe_ingredients
  recipe_id       uuid not null references recipes on delete cascade
  position        int not null
  raw_text        text not null                                -- always kept (AC-18)
  parsed          boolean not null
  qty             numeric null    -- upper bound if range (AC-44)
  qty_low         numeric null    -- lower bound, display only
  unit            text null       -- canonical unit code, e.g. 'g','dl','spsk','fed','stk'
  item_name       text null
  note            text null       -- prep words (AC-14)

planned_dinners                                               -- keyed by DATE (AC-45)
  household_id    uuid not null references households
  date            date not null
  recipe_id       uuid not null references recipes on delete cascade   -- AC-25 clear
  servings        int  not null check (>0)
  unique (household_id, date)

grocery_lists
  household_id    uuid not null references households
  start_date      date not null
  end_date        date not null                                -- start+6
  plan_hash       text not null                                -- AC-36 staleness
  generated_at    timestamptz not null
  unique (household_id, start_date)

grocery_items
  list_id         uuid not null references grocery_lists on delete cascade
  source          text not null check in ('recipe','manual','unparsed')
  item_key        text null       -- normalised key (null for unparsed)
  display_name    text not null
  qty             numeric null    -- in base unit (g / ml / count)
  unit            text null       -- display unit after formatting
  dimension       text null       -- 'mass'|'volume'|'count:<unit>'
  aisle           text not null
  sources         text[] not null default '{}'                -- recipe titles (AC-47)
  checked         boolean not null default false
  position        int not null

aisle_overrides                                              -- AC-34
  household_id    uuid references households
  item_key        text
  aisle           text not null
  primary key (household_id, item_key)

staples                                                      -- AC-40, 41
  household_id    uuid references households
  item_key        text
  display_name    text not null
  primary key (household_id, item_key)
```

### Domain types (TypeScript)

```ts
type Dimension = 'mass' | 'volume' | `count:${string}`;   // count:stk, count:fed, count:dåse...
type ParsedLine =
  | { parsed: true;  raw: string; qty: number | null; qtyLow: number | null;
      unit: string | null; item: string; note: string | null }
  | { parsed: false; raw: string };
type RawRecipe = { title: string; servings: number | null; lines: string[];
                   sourceUrl?: string; sourcePhoto?: string };
type GroceryLine = { source: 'recipe'|'unparsed'; itemKey: string|null; displayName: string;
                     qty: number|null; unit: string|null; dimension: Dimension|null; aisle: Aisle };
type Aisle = 'Frugt & grønt'|'Mejeri'|'Kød & fisk'|'Brød'|'Kolonial'|'Frost'|'Andet';
```

### Server Actions (internal API)

All actions call `requireMember()` first, validate input with Zod, and scope every query by `householdId` (AC-8).

| Action | Input | ACs |
|---|---|---|
| `createHousehold` | `{ name }` | 3 |
| `joinHousehold` | `{ code }` | 4, 5, 6 |
| `regenerateInvite` | none | 7 |
| `updateSettings` | `{ householdSize, weekStart }` | 10, 45 |
| `importFromUrl` | `{ url }` → `RecipeDraft` (not saved) | 11, 13, 14, 18, 19 |
| `importFromPhoto` | `FormData(photo)` → `RecipeDraft` | 12, 13, 14, 18, 19 |
| `saveRecipe` / `updateRecipe` | `RecipeDraft` | 15–17, 20 |
| `deleteRecipe` | `{ id, confirm }` → returns affected dates if not confirmed | 25 |
| `setDinner` / `clearDinner` | `{ date, recipeId?, servings? }` | 22, 23 |
| `generateList` | `{ weekStart }` | 26–36, 40, 44 |
| `toggleItem` / `addManualItem` / `deleteItem` | … | 37–39 |
| `setAisle` | `{ itemKey, aisle }` | 34 |
| `addStaple` / `removeStaple` | `{ itemKey, displayName }` | 40, 41 |

## 4. Key algorithms

### 4.1 Danish ingredient parser (`domain/ingredient-parser.ts`)
1. Normalise: trim, collapse whitespace, turn Unicode fractions (½ ¼ ¾ ⅓) and `1/2` into numbers, and treat comma decimals (`1,5`) as decimals.
2. Quantity: a number, a mixed number (`1 ½`), or a range (`2-3`, `2–3`). A range gives `qtyLow` and `qty` (the upper bound, AC-44).
3. Unit: match the next token against the unit table, case-insensitive, with optional trailing `.`. Synonyms: `spsk/spiseske(er)`, `tsk/teske(er)`, `dl/deciliter`, `g/gram`, `kg/kilo`, `stk/stk.`, `fed`, `knivspids`, `dåse`, `bundt`, `pk/pakke`, plus US units (`cup(s)`, `oz`, `lb`, `tbsp`, `tsp`) so they can be converted to metric.
4. Item and note: the rest of the line, split at the first comma or at a known prep word (`hakket`, `finthakket`, `revet`, `skåret i tern`, `i skiver`, `smeltet`, `blødt`…). Anything after that becomes the `note` (AC-14).
5. If no item name is left, or the line looks like a heading (it ends with `:`), return `{ parsed: false }` (AC-18).

### 4.2 Units (`domain/units.ts`)
- **Mass:** base unit g (`kg` = 1000, `oz` = 28.35, `lb` = 453.6).
- **Volume:** base unit ml (`l` = 1000, `dl` = 100, `cl` = 10, `spsk` = 15, `tsk` = 5, `knivspids` = 0.5, `cup` = 240, `tbsp` = 15, `tsp` = 5, `fl oz` = 29.57).
- **Count:** each count unit is its own dimension (`count:stk`, `count:fed`, `count:dåse`…). A line with a quantity but no unit counts as `count:stk`. Different count units are never converted into each other (see the spec edge case).
- **Plural forms** (AC-48): each count unit has a singular and a plural form (`dåse/dåser`, `pakke/pakker`, `bundt/bundter`; `stk` and `fed` stay the same), chosen when the amount is shown.
- **Recipe sources** (AC-47): `buildGroceryList` keeps the list of recipe titles behind each line. It is stored as `grocery_items.sources text[]`.
- **Display** (AC-31): mass below 1000 g is shown in g, otherwise kg with one decimal. Volume below 100 ml is shown in ml, below 1000 ml in dl, otherwise l.

### 4.3 Rounding (`domain/rounding.ts`, AC-32)
Rounding applies to the base-unit total after summing (rounding each line first and then summing would inflate totals): count rounds up to the next whole number; mass and volume round up to a step of 5 below 100, 25 from 100 up to 1000, and 100 from 1000.

### 4.4 Item key (`domain/item-key.ts`, AC-28)
`key = lemma(lowercase(trim(name)))`:
1. Look the name up in a curated irregular-plural dictionary (`gulerødder→gulerod`, `æg→æg`, `kartofler→kartoffel`, `tomater→tomat`, `løg→løg`…).
2. Otherwise strip a regular plural suffix (`-er`, `-e`, `-r`), but only when the stripped form is in the known-ingredient lexicon (about 300 common Danish ingredients). Stripping only known forms stops false merges such as `mælk`.
3. Otherwise use the lowercased name as-is. Words like `rød` or `hakket` are never removed (with prep words already split off in 4.1), so `rødløg` and `løg` stay separate.

### 4.5 Grocery generation (`domain/grocery.ts`)
```
for each planned dinner in [start, start+6]:
  factor = slot.servings / recipe.servings                    (AC-27)
  for each ingredient:
    unparsed → emit verbatim line, aisle 'Andet'               (AC-35)
    parsed   → key, dim = dimension(unit), base = toBase(qty*factor, unit)
group by (key, dim) → sum base                                 (AC-29, AC-30)
drop groups whose key ∈ staples → collected into staplesSection (AC-40)
round(base, dim) → format display unit                         (AC-31, AC-32)
aisle = override[key] ?? defaultAisle[key] ?? 'Andet'          (AC-33, AC-34)
sort by aisle order, then name
```
Lines with no quantity ("salt") have a null amount. In a group with no quantities they stay null. When some lines in a group have quantities, the quantities are summed and the group is marked "+ efter smag".

### 4.6 Regenerate (`domain/regenerate.ts`, AC-36)
`merge(oldItems, newLines)`:
- Keep every `source = 'manual'` item unchanged.
- Recipe items: a new line whose `(itemKey, dimension)` matches an old checked item keeps `checked = true`. For unparsed lines the match is on `display_name`.
- Recipe items that were deleted earlier come back, because the list is regenerated from the plan. This is documented as expected behaviour.

`plan_hash` = sha256 of the sorted `(date, recipe_id, servings, recipe.updated_at)` for the week, plus a hash of the staples and aisle overrides. The list page compares the stored hash with the current one to show "Listen er forældet" (AC-36).

### 4.7 Weeks (`domain/weeks.ts`, AC-21, AC-45)
Dinners are stored by date, so a week is just `[weekStart(d, firstDay), +6]`. Changing `week_start` doesn't touch any rows, so it regroups the dates automatically. Existing `grocery_lists` keep their own `start_date`/`end_date`. The week view looks for a list whose `start_date` equals the week start; lists with other ranges are listed under past lists (`/lists`).

### 4.8 Recipe import (`import/`)
**URL** (`importFromUrl`):
1. `fetch-url.ts`: allow only http and https, resolve DNS and reject private, loopback, and link-local IPs (SSRF), allow at most 3 redirects with each one checked again, time out after 10 s, cap the body at 5 MB, and require an HTML content type.
2. `jsonld.ts`: find a `<script type="application/ld+json">` containing `@type: Recipe` (also inside `@graph`) and read `name`, `recipeYield` (parse the first integer), and `recipeIngredient[]`. Most Danish recipe sites (Valdemarsro, Arla, mummum, DR Mad…) publish this, so the common path needs no LLM.
3. If there's no JSON-LD, strip the HTML to readable text (about 30k characters at most) and use the Claude extraction in 4.9.
4. If nothing usable comes back (no ingredients), fail with "Ingen opskrift fundet" (AC-19).

**Photo** (`importFromPhoto`):
1. The client shrinks the image to at most 2000 px on the long side and re-encodes it as JPEG. This also turns iPhone HEIC photos into JPEG where the browser allows. The server then checks the image type (jpeg/png/webp) and the size (8 MB or less).
2. Upload the photo to Supabase Storage at `recipe-photos/{householdId}/{uuid}.jpg`.
3. Run the Claude extraction in 4.9 with the image.

Both paths give a `RawRecipe`. The lines go through `ingredient-parser`, which produces a `RecipeDraft` that is returned to the review form and **not saved** (AC-15, AC-16). A photo whose draft is cancelled stays in storage. A daily clean-up job removes photos that no recipe references after 24 h (later task, low priority).

### 4.9 Claude extraction (`import/claude-extract.ts`)
- SDK `@anthropic-ai/sdk`, model `claude-opus-5-5`, `client.messages.parse()` with a Zod schema (structured outputs):
  `{ found: boolean, title: string, servings: number | null, ingredient_lines: string[] }`
- Effort is set to `low` explicitly, because this is plain extraction (Opus 5.5 defaults to `medium`). `max_tokens` is about 4000.
- Server-side refusal fallback is on (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). The code checks `stop_reason` before reading the content.
- System prompt (Danish-aware): copy the ingredient lines **exactly as written**, one string per line, keep section headings out, don't translate or normalise, and set `found = false` if the image or text is not a recipe. The model doesn't parse quantities, because the deterministic parser does that.
- Photos are sent as a base64 `image` content block before the text instruction.
- The API key goes in a Vercel environment variable (`ANTHROPIC_API_KEY`) and is used only on the server.
- Errors (rate limit, timeout, refusal, `found = false`) become the AC-19 error message.

### 4.10 Auth & household isolation (AC-1, AC-2, AC-8)
- Supabase magic link. `src/middleware.ts` refreshes the session and redirects signed-out users to `/login`.
- `requireMember()` reads the user from the session cookie, looks up `members` (sending users with no household to `/onboarding`), and returns `householdId`.
- Every function in `server/repos/*` takes `householdId` as its first parameter, and every query filters on it. The DB client is imported only from `server/` (the `server-only` package enforces this).
- Invite codes are 8 characters from a Crockford base32 alphabet (no 0/O/1/I), created with `crypto.randomInt`. The link is `/join/{code}`.

### 4.11 UI
- Mobile-first: one column, bottom tab bar (Plan · Liste · Opskrifter · Indstillinger), touch targets at least 44 px, no fixed widths (AC-42).
- All strings live in `i18n/da.ts`, with no hard-coded text in components (AC-43). A unit test checks that every exported key is a non-empty string.
- The list page groups items by aisle, has a checkbox on every row, swipe or overflow actions ("Slet", "Skift afdeling", "Haves altid"), a collapsed staples section, and an "Opdater liste" banner when the list is out of date.

## 5. Decisions & rejected alternatives

| Decision | Chosen | Rejected and why |
|---|---|---|
| Framework | Next.js full-stack TS | **Separate SPA + REST API**: two deployables and more glue for a small team. **Django/.NET**: fine, but one language end-to-end and the Vercel/Supabase free tiers fit the MVP best. |
| Data & auth vendor | Supabase (Postgres + Auth + Storage) | **Firebase**: a document store doesn't suit the relational plan/list data. **Self-hosted Postgres + Auth.js**: more operations work, and email delivery has to be set up separately. |
| Household isolation | Server-only DB access through `requireMember()`-scoped repos, plus integration tests | **Postgres RLS via supabase-js from the client**: strong, but splits logic between SQL policies and TS and is harder to unit test. Kept as possible hardening later. |
| Ingredient parsing | Deterministic TS parser for every source; the LLM only transcribes raw lines | **LLM parses quantities and units directly**: not deterministic, can't be unit-tested for AC-13/14/44, and silently changes numbers. **Third-party recipe-parse API**: weak Danish support, adds a vendor. |
| URL import | JSON-LD first, LLM fallback | **LLM always**: slower and more expensive, when most Danish recipe sites already publish structured data. **Site-specific scrapers**: break easily and take a lot of upkeep. |
| Photo extraction | Claude vision + structured outputs | **Tesseract OCR + heuristics**: poor on photos of cookbook pages and on layout (ingredient lists next to method text). |
| LLM model | `claude-opus-5-5` at effort `low` | A smaller model (`claude-sonnet-5-5` or `claude-haiku-5-5`) would cost less. Switch only after measuring accuracy on the fixture set (see Risks). |
| Plan storage | Dinners keyed by date | **Week rows with 7 columns**: makes AC-45 (changing the week start) need a data migration. |
| Staleness | Stored `plan_hash` | **Triggers or updated_at on many tables**: more moving parts. **Always regenerate on view**: would lose manual edits and checks without an explicit action. |
| Live sync | None (refresh) | Explicitly out of scope in the spec. Supabase Realtime can be added later. |
| Name matching | Dictionary + lexicon-gated suffix stripping | **Plain suffix stripping**: false merges. **Stemmer library (Snowball Danish)**: over-stems ("mælk"), hard to predict. |

## 6. Testing strategy

**Layers**
1. **Unit (Vitest, `tests/unit/`)** covers pure `domain/` and `import/jsonld.ts`. Most ACs are proved here. They are fast and run on every commit.
2. **Integration (Vitest, `tests/integration/`)** runs Server Actions and repos against a real local Postgres (Supabase CLI `supabase start`, or a Docker Postgres with migrations applied). Auth is faked with a test helper that sets the session user. Claude and HTTP fetch are stubbed with recorded fixtures.
3. **E2E (Playwright, `tests/e2e/`)** runs the main flows in Chromium and WebKit at a 360×740 viewport and at desktop size. Magic-link sign-in is skipped with a test-only session seeding route, enabled only when `NODE_ENV=test`.
4. **Extraction eval (manual, `pnpm eval:import`)** runs real Claude calls against about 20 Danish recipe photos and about 10 URLs without JSON-LD, and reports the line-level match rate. It is not part of CI because it costs money, and it is run before changing the model or prompt.

**AC → test map**

| AC | Test |
|---|---|
| 1, 2 | e2e `auth.spec.ts`: signed-out user is redirected; same user on a second browser context sees the same household |
| 3–7 | integration `household.test.ts`: create, join, invalid code, already-member, regenerate invalidates old code; e2e join via `/join/{code}` |
| 8 | integration `isolation.test.ts`: two households, every repo or action called with household A cannot read or modify B's rows |
| 9 | e2e: member A changes the plan, member B reloads and sees it |
| 10 | integration `settings.test.ts`: validation (>0, 1..7) |
| 11 | unit `jsonld.test.ts` (fixtures from Danish sites) + integration `import-url.test.ts` (stubbed fetch) |
| 12 | integration `import-photo.test.ts` (stubbed Claude response) + unit for the Zod schema handling `found=false` |
| 13, 14, 44 | unit `ingredient-parser.test.ts`: table-driven, 60+ Danish lines (fractions, ranges, units, prep notes) |
| 15–17 | e2e `import.spec.ts` review form: edit, add or delete a line, cancel, blocked save without servings |
| 18 | unit parser (heading or unparseable → `parsed:false`) + e2e highlighted row |
| 19 | unit `fetch-url.test.ts` (SSRF block, timeout, non-HTML) + integration (Claude `found=false`, refusal) |
| 20 | integration `recipes.test.ts` edit and delete |
| 21, 24, 45 | unit `weeks.test.ts` (all 7 week starts, regrouping) + integration: changing week_start keeps dinner dates and old lists |
| 22, 23 | integration `plan.test.ts`: default servings = household size, override, clear |
| 25 | integration: delete returns affected dates without confirm, clears slots with confirm |
| 26 | integration `lists.test.ts`: one list per (household, start_date), past lists listed |
| 27 | unit `grocery.test.ts`: scaling factor |
| 28 | unit `item-key.test.ts`: plural, case, `rødløg≠løg` |
| 29, 30 | unit `grocery.test.ts`: g+kg sum, dl+spsk sum, g vs dl separate, stk vs fed separate |
| 31 | unit `units.test.ts`: US→metric, display unit thresholds |
| 32 | unit `rounding.test.ts`: boundary table (97→100, 101→125, 1010→1100, 1.3 eggs→2) |
| 33, 34 | unit `aisles.test.ts` + integration: override persists to the next generation |
| 35 | unit `grocery.test.ts`: unparsed is verbatim, not merged, under Andet |
| 36 | unit `regenerate.test.ts` + unit `plan-hash.test.ts` + e2e out-of-date banner |
| 37–39 | integration `list-items.test.ts` + e2e check-off |
| 40, 41 | unit `grocery.test.ts` (staples excluded, collected) + integration add/remove staple |
| 42 | e2e: every main page at 360 px wide, `document.scrollingElement.scrollWidth <= 360` |
| 43 | unit `i18n.test.ts` + e2e spot check of Danish labels |

**CI:** GitHub Actions runs `pnpm lint && pnpm typecheck && pnpm test:unit && pnpm test:integration` (Postgres service container) and `pnpm test:e2e` on pull requests.

## 7. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Claude transcribes photo lines incorrectly (handwriting, glare, two-column layout) | Wrong list | Review form is required (AC-15), eval set before prompt or model changes, raw photo shown next to the form |
| Danish plural/lemma coverage is incomplete | Duplicate lines ("tomat" and "tomater") | Curated dictionary grows from real data. Unknown names never over-merge (the safe failure). Later: let users merge manually |
| JSON-LD missing or malformed on some sites | Falls back to the LLM (slower, costs money) | Fallback already designed. Log which domains fall back |
| LLM cost at Opus pricing | Budget | JSON-LD path skips the LLM. Effort `low`, image shrinking. Measure per-import cost and consider a smaller model after the eval |
| SSRF through URL import | Security | Strict fetch guard (4.8) with unit tests. Fetch runs only on the server, with no credentials |
| No live sync: concurrent edits overwrite each other (last write wins) | Confusing in-store edits | Accepted for MVP (spec). Item-level updates (toggle one row) keep conflicts small |
| Supabase/Vercel free-tier limits or vendor lock-in | Operations | Drizzle with plain Postgres keeps the DB portable. Auth is the only deep Supabase dependency, wrapped in `server/auth.ts` |
| Mixed-quantity groups ("salt" with and without an amount) | Odd display | Rule in 4.5 ("+ efter smag"), with unit tests |
| Orphaned photos from cancelled imports | Storage clutter | Clean-up job (low-priority task) |
