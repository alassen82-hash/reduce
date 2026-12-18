# Plan: Meal Plan & Grocery List MVP

Spec: [spec.md](./spec.md). The repo starts empty (only `readme.md`), so this plan picks the stack as well as the design. The app runs **only on the owner's Windows PC**. Other devices reach it **only through Tailscale** (see the spec's Constraints).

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

The UI built in §4.12 should follow these screens and the `Theme` colour tokens defined there (Page, Surface, Ink, Muted, Line, Primary, PrimarySoft, Accent, AccentSoft, Danger).

## 1. Stack

| Concern | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Web framework | Next.js (App Router), React Server Components and Server Actions, mobile-first UI |
| Styling | Tailwind CSS |
| Database | SQLite, a single file at `data/app.db`, through `better-sqlite3` |
| ORM / migrations | Drizzle ORM and drizzle-kit (SQL migrations checked into `db/migrations/`, applied when the app starts) |
| Auth | Local accounts: username and password hashed with argon2id (`@node-rs/argon2`), plus our own sessions table with an HTTP-only cookie (AC-1, AC-1a–c, AC-2) |
| Photo storage | Local folder `data/photos/{householdId}/{uuid}.jpg`, served only through an authenticated route |
| Recipe extraction (photo and unstructured pages) | Claude through OpenRouter's chat completions API (plain `fetch`), model `anthropic/claude-opus-5.5`, with structured outputs and image input |
| Validation | Zod (form input, Server Action input, and LLM output schema) |
| Runtime / hosting | The owner's Windows PC: `next start` bound to `127.0.0.1:3000`, kept running by a Windows service (NSSM) that starts with Windows |
| Remote access | Tailscale on the PC and every phone. `tailscale serve --https=443 http://127.0.0.1:3000` gives `https://<pc>.<tailnet>.ts.net` with a valid certificate, reachable only inside the tailnet (AC-2a). Funnel stays off. |
| Backups | A nightly SQLite online backup (`VACUUM INTO`) plus a copy of the photos folder, kept in `data/backups/` for 14 days. The owner can point it at a OneDrive or USB folder. |
| Tests | Vitest (unit and integration), Playwright (e2e and the mobile viewport) |
| Package manager | npm (see §8) |

## 2. Architecture

```
Browser (phone / desktop)
   │  Server Components (reads) + Server Actions (writes)
   ▼
   │  HTTPS, tailnet only
   ▼
tailscale serve  (on the PC, https://<pc>.<tailnet>.ts.net → 127.0.0.1:3000)
   ▼
Next.js app on the Windows PC (127.0.0.1:3000, Windows service)
   ├── app/            routes & UI (Danish copy)
   ├── server/         auth + sessions, data access, use-cases
   ├── domain/         PURE logic – no I/O (parser, units, aggregation, rounding)
   └── import/         URL fetch + JSON-LD, Claude extraction
   │
   ├──► data/app.db     SQLite via Drizzle (server-only)
   ├──► data/photos/    recipe photos on local disk
   └──► Claude API      the only outside call (photo / unstructured-page extraction)
```

**Core idea:** all the hard rules (parsing Danish ingredients, converting units, scaling, rounding, matching names, deciding aisles and staples) live in `src/domain/` as pure functions. They need no database or network, so most acceptance criteria can be tested with fast unit tests. The LLM only turns a photo or messy page into raw text: title, servings, and raw ingredient lines. Every raw line, whatever its source, then goes through the same deterministic parser.

### Directory layout (to be created)

```
src/
  app/
    (auth)/login/page.tsx                 username + password sign-in (AC-1, AC-1b)
    (auth)/signup/page.tsx                create local account (AC-1a)
    photos/[...path]/route.ts             authenticated photo serving (household-scoped)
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
    sessions.ts                           create/validate/revoke sessions, login throttling
    passwords.ts                          argon2id hash/verify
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
scripts/
  reset-password.ts                       `npm run reset-password -- <username>` on the PC (AC-1c)
  backup.ts                               nightly DB + photos backup
  install-service.ps1                     registers the Windows service (NSSM) + backup task
docs/
  running-locally.md                      setup: Node, npm, Tailscale, serve, service, API key
tests/
  unit/        (Vitest, domain/ and import/ with fixtures)
  integration/ (Vitest + temporary SQLite file per test run)
  e2e/         (Playwright)
  fixtures/    (HTML pages, photos, recorded Claude responses)
```

## 3. Data model

All tables have an `id` primary key (a UUID stored as text) and `created_at` unless noted. In SQLite: timestamps and dates are ISO text, booleans are integers, decimals are `real`, and `text[]` columns are JSON text. Foreign keys are on (`PRAGMA foreign_keys = ON`), and the database runs in WAL mode.

```
users                                                        -- AC-1, AC-1a
  username        text not null unique (case-insensitive)
  display_name    text not null
  password_hash   text not null   -- argon2id

sessions                                                     -- AC-1c, AC-2
  id              text pk         -- sha256 of the random cookie token
  user_id         references users on delete cascade
  expires_at      timestamp not null   -- 30 days, sliding

login_attempts                                               -- AC-1b throttling
  username        text
  attempted_at    timestamp

households
  name            text not null
  household_size  int  not null default 2  check (>0)          -- AC-10, AC-22
  week_start      smallint not null default 1 check (1..7)     -- ISO weekday, 1=Mon (AC-10)
  invite_code     text not null unique                         -- AC-7

members                                   -- one row per user; PK enforces one household (AC-6)
  user_id         pk references users
  household_id    not null references households

recipes
  household_id    uuid not null references households
  title           text not null
  servings        int  not null check (>0)                     -- AC-17
  source_url      text null
  source_photo    text null       -- storage path
  created_by      references users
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
2. Save the photo to `data/photos/{householdId}/{uuid}.jpg`. It is served only through `/photos/...`, which checks that the photo belongs to the signed-in member's household.
3. Run the Claude extraction in 4.9 with the image.

Both paths give a `RawRecipe`. The lines go through `ingredient-parser`, which produces a `RecipeDraft` that is returned to the review form and **not saved** (AC-15, AC-16). A photo whose draft is cancelled stays in storage. A daily clean-up job removes photos that no recipe references after 24 h (later task, low priority).

### 4.9 Claude extraction (`import/claude-extract.ts`)
- OpenRouter's `POST /api/v1/chat/completions` with plain `fetch` (no SDK). Model `anthropic/claude-opus-5.5` by default; `OPENROUTER_MODEL` overrides it. Structured outputs with a strict JSON schema, and the answer is checked again with Zod:
  `{ found: boolean, title: string, servings: number | null, ingredient_lines: string[] }`
- Effort is set to `low` explicitly (`reasoning.effort`), because this is plain extraction. `max_tokens` is about 4000.
- `provider.require_parameters` routes only to providers that honour the schema, and `provider.data_collection: "deny"` skips providers that keep prompts for training.
- The code checks `finish_reason` before reading the content: `content_filter` or a refusal becomes "refused", `length` becomes "unavailable". Rate limits, 5xx and network errors are retried twice; 401 (bad key) and 402 (credits used up) are logged clearly and not retried.
- There is no server-side refusal fallback on this route (it is an Anthropic API feature).
- System prompt (Danish-aware): copy the ingredient lines **exactly as written**, one string per line, keep section headings out, don't translate or normalise, and set `found = false` if the image or text is not a recipe. The model doesn't parse quantities, because the deterministic parser does that.
- Photos are sent as a base64 data URL (`image_url` content part) before the text instruction.
- The API key goes in `.env.local` on the PC (`OPENROUTER_API_KEY`, which is git-ignored) and is used only on the server.
- Errors (rate limit, timeout, refusal, `found = false`) become the AC-19 error message.

### 4.10 Auth & household isolation (AC-1, AC-2, AC-8)
- **Accounts:** sign-up asks for a username (3–32 characters, `[a-z0-9._-]`, unique regardless of case), a display name, and a password of at least 8 characters. Passwords are hashed with argon2id (AC-1a).
- **Sessions:** a random 32-byte token goes in an HTTP-only, `Secure`, `SameSite=Lax` cookie, and only its sha256 is stored in `sessions`. Sessions expire after 30 days, extended on use. Signing out deletes the row.
- **Throttling** (AC-1b): after 5 failed attempts for a username within 15 minutes, further attempts are refused for 15 minutes. Every failure shows the same message, "Forkert brugernavn eller adgangskode".
- **Reset** (AC-1c): `npm run reset-password -- <username>` runs only on the PC. It asks for the new password, stores the new hash, and deletes that user's sessions.
- `src/proxy.ts` (Next 16's name for middleware) redirects signed-out users to `/login`. Server Actions rely on Next's built-in Origin check, with `serverActions.allowedOrigins` set to the tailnet host name.
- `requireMember()` reads the user from the session cookie, looks up `members` (sending users with no household to `/onboarding`), and returns `householdId`.
- Every function in `server/repos/*` takes `householdId` as its first parameter, and every query filters on it. The DB client is imported only from `server/` (the `server-only` package enforces this).
- Invite codes are 8 characters from a Crockford base32 alphabet (no 0/O/1/I), created with `crypto.randomInt`. The link is `/join/{code}`.

### 4.11 Running on the PC (AC-2a)
- `next start -H 127.0.0.1 -p 3000` means the app never listens on the LAN or public network interfaces.
- `tailscale serve --bg --https=443 http://127.0.0.1:3000` publishes it inside the tailnet only, with an automatic HTTPS certificate. HTTPS also lets the clipboard (copying the invite code) and camera capture work on phones.
- Members install Tailscale on their phone and join the owner's tailnet, or the owner shares the PC node with them.
- `scripts/install-service.ps1` registers the app as a Windows service (NSSM) that restarts on failure, and adds a Task Scheduler job for `scripts/backup.ts` at 03:00.
- `docs/running-locally.md` covers the one-time setup: Node LTS, `npm ci`, `npm run build`, `.env.local`, Tailscale and serve, the service, and how to keep the PC from sleeping while the app is needed.

### 4.12 UI
- The "Log ind" screen changes from the prototype: username and password fields instead of e-mail, plus a "Opret konto" link to the sign-up screen.
- Mobile-first: one column, bottom tab bar (Plan · Liste · Opskrifter · Indstillinger), touch targets at least 44 px, no fixed widths (AC-42).
- All strings live in `i18n/da.ts`, with no hard-coded text in components (AC-43). A unit test checks that every exported key is a non-empty string.
- The list page groups items by aisle, has a checkbox on every row, swipe or overflow actions ("Slet", "Skift afdeling", "Haves altid"), a collapsed staples section, and an "Opdater liste" banner when the list is out of date.

## 5. Decisions & rejected alternatives

| Decision | Chosen | Rejected and why |
|---|---|---|
| Framework | Next.js full-stack TS, run with `next start` on the PC | **Separate SPA + REST API**: two processes and more glue. **Django/.NET**: fine, but one language end-to-end keeps it simple. |
| Database | SQLite file | **Local PostgreSQL (or in Docker)**: one more service to install, update and keep running on a home PC, for a few users. SQLite in WAL mode handles that load easily, and backup is a file copy. **Supabase/cloud**: ruled out by the local-only constraint. |
| Auth | Own username/password + sessions table | **E-mail magic link**: needs an outside e-mail service (a non-goal). **Auth.js credentials provider**: it discourages credentials and adds little over about 100 lines of session code we can test. **Lucia**: deprecated. **No sign-in**: rejected in the spec. |
| Remote access | Tailscale serve (tailnet-only HTTPS) | **LAN only**: doesn't work in the store. **Port forwarding or Funnel**: exposes the app to the internet. **Self-signed LAN certificates**: a certificate to install on every phone. |
| Process manager | NSSM Windows service | **pm2 on Windows**: unreliable start on boot. **Running in a terminal**: stops on logout or reboot. |
| Household isolation | Server-only DB access through `requireMember()`-scoped repos, plus integration tests | **Database-level policies**: SQLite has none. Scoped repos with an isolation test sweep are enough here. |
| Ingredient parsing | Deterministic TS parser for every source; the LLM only transcribes raw lines | **LLM parses quantities and units directly**: not deterministic, can't be unit-tested for AC-13/14/44, and silently changes numbers. **Third-party recipe-parse API**: weak Danish support, adds a vendor. |
| URL import | JSON-LD first, LLM fallback | **LLM always**: slower and more expensive, when most Danish recipe sites already publish structured data. **Site-specific scrapers**: break easily and take a lot of upkeep. |
| Photo extraction | Claude vision + structured outputs | **Tesseract OCR + heuristics**: poor on photos of cookbook pages and on layout (ingredient lists next to method text). |
| LLM model | `claude-opus-5-5` at effort `low` | A smaller model (`claude-sonnet-5-5` or `claude-haiku-5-5`) would cost less. Switch only after measuring accuracy on the fixture set (see Risks). |
| Plan storage | Dinners keyed by date | **Week rows with 7 columns**: makes AC-45 (changing the week start) need a data migration. |
| Staleness | Stored `plan_hash` | **Triggers or updated_at on many tables**: more moving parts. **Always regenerate on view**: would lose manual edits and checks without an explicit action. |
| Live sync | None (refresh) | Explicitly out of scope in the spec. Server-sent events could be added later. |
| Name matching | Dictionary + lexicon-gated suffix stripping | **Plain suffix stripping**: false merges. **Stemmer library (Snowball Danish)**: over-stems ("mælk"), hard to predict. |

## 6. Testing strategy

**Layers**
1. **Unit (Vitest, `tests/unit/`)** covers pure `domain/` and `import/jsonld.ts`. Most ACs are proved here. They are fast and run on every commit.
2. **Integration (Vitest, `tests/integration/`)** runs Server Actions and repos against a fresh temporary SQLite file with the migrations applied. No Docker is needed. Auth is faked with a test helper that creates a user and session. Claude and HTTP fetch are stubbed with recorded fixtures.
3. **E2E (Playwright, `tests/e2e/`)** runs the main flows in Chromium and WebKit at a 360×740 viewport and at desktop size, against `next start` on a temporary DB. Tests sign up and sign in through the real forms.
4. **Extraction eval (manual, `npm run eval:import`)** runs real Claude calls against about 20 Danish recipe photos and about 10 URLs without JSON-LD, and reports the line-level match rate. It is not part of CI because it costs money, and it is run before changing the model or prompt.

**AC → test map**

| AC | Test |
|---|---|
| 1, 2 | e2e `auth.spec.ts`: signed-out user is redirected; same user on a second browser context sees the same household |
| 1a, 1b | unit `passwords.test.ts` (hash is argon2id, verify works) + integration `accounts.test.ts` (unique username regardless of case, password rules, the same error for wrong user or wrong password, throttling after 5 failures) |
| 1c | integration `reset-password.test.ts`: the script changes the hash and deletes sessions |
| 2a | integration: the server config binds to 127.0.0.1; manual checklist in `docs/running-locally.md` (not reachable on the LAN IP, reachable on the tailnet URL) |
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
| 46 | integration `settings.test.ts`: members list scoped to the household |
| 47 | unit `grocery.test.ts` (sources per line) + integration list-items |
| 48 | unit `units.test.ts`: plural forms |

**CI:** GitHub Actions (on a `windows-latest` runner, to match the PC) runs `npm run lint`, `typecheck`, `test:unit`, `test:integration` and `test:e2e` on pull requests. CI only tests; nothing is deployed.

## 7. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Claude transcribes photo lines incorrectly (handwriting, glare, two-column layout) | Wrong list | Review form is required (AC-15), eval set before prompt or model changes, raw photo shown next to the form |
| Danish plural/lemma coverage is incomplete | Duplicate lines ("tomat" and "tomater") | Curated dictionary grows from real data. Unknown names never over-merge (the safe failure). Later: let users merge manually |
| JSON-LD missing or malformed on some sites | Falls back to the LLM (slower, costs money) | Fallback already designed. Log which domains fall back |
| LLM cost at Opus pricing | Budget | JSON-LD path skips the LLM. Effort `low`, image shrinking. Measure per-import cost and consider a smaller model after the eval |
| SSRF through URL import | Security | Strict fetch guard (4.8) with unit tests. Fetch runs only on the server, with no credentials |
| No live sync: concurrent edits overwrite each other (last write wins) | Confusing in-store edits | Accepted for MVP (spec). Item-level updates (toggle one row) keep conflicts small |
| PC off, asleep or offline | App unreachable, also in the store | Documented in setup: power plan with no sleep while on mains, and the service starts on boot. Accepted for MVP. |
| Disk failure or accidental deletion loses all data | Data loss | Nightly backups (DB and photos) with 14-day retention. The docs recommend pointing the backup folder at OneDrive or a USB disk. Restore steps are documented. |
| A tailnet device is lost or shared too widely | Unauthorised access | App sign-in is still required. The owner removes the device in the Tailscale admin. Funnel stays off. |
| Windows-specific native module (`better-sqlite3`) build problems | Setup friction | Use a Node LTS with prebuilt binaries, and run CI on Windows. |
| Mixed-quantity groups ("salt" with and without an amount) | Odd display | Rule in 4.5 ("+ efter smag"), with unit tests |
| Orphaned photos from cancelled imports | Storage clutter | Clean-up job (low-priority task) |

## 8. Implementation notes (deviations found while building)

- **npm instead of pnpm.** pnpm isn't installed on the PC and Node 26 ships without corepack, so the project uses npm and a committed `package-lock.json`. `@types/node` is pinned to ^24 because Vitest 5 needs ≥22.
- **Next.js 16.5.** Middleware is now `src/proxy.ts` (it runs on the Node runtime). `cacheComponents` is left off, so pages render per request as in the classic App Router model. Server Actions accept 10 MB bodies for photo uploads.
- **`server-only` in scripts and tests.** Scripts run with `tsx --conditions=react-server`, and Vitest aliases `server-only` to its empty module.
- **OpenRouter instead of the Anthropic API.** The owner chose OpenRouter to use credits they already had. Same model and price; lost: the server-side refusal fallback. See §4.9.
- **Missing API key.** When a recipe needs Claude and `OPENROUTER_API_KEY` is not set, the import returns `not-configured` instead of `unavailable`. The screen says AI import isn't set up (not "try again later"), and the server log says to add the key to `.env.local` and restart.
- **E2E test seam.** With `E2E_FAKE_IMPORT=1`, the URL fetch and the Claude call are replaced with local fixtures, so Playwright runs need neither the network nor an API key. The seam is off unless that variable is set.
- **Session cookie** is named `madplan_session`. It is `Secure` whenever the request isn't to localhost/127.0.0.1 (that is, through `tailscale serve`).
- **Layout.** Data access lives in flat modules in `src/server/` (`recipes.ts`, `plan.ts`, `lists.ts`, `list-items.ts`, `households.ts`, `accounts.ts`, `photos.ts`) rather than `server/repos/`. Server Actions are in `src/app/actions/`. Import code is in `src/import/`, and the backup and photo clean-up in `src/ops/`, so the scripts and tests can share them.
- **Routes.** Past lists open at `/lists/[id]`, so a list made before a week-start change stays viewable at its own date range (AC-45). `/plan` and `/list` redirect to the current week.
- **Review form.** Parsed lines are edited as separate fields (amount, unit, ingredient, note) and unparsed lines as text, which is parsed again in the browser when the member leaves the field. The server normalises every line again on save. "Skriv opskriften selv" opens an empty form.
- **Service and nightly task.** NSSM runs `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000` directly, with no npm wrapper. The 03:00 task runs `npm run nightly`, which cleans up photos and then backs up.
- **Photos.** A photo whose import finds no recipe is deleted straight away. The nightly clean-up handles drafts that were cancelled.
- **Aisle and staple changes** apply to the open list straight away. A list that was up to date stays up to date (its stored hash is refreshed), so the "out of date" banner only appears when the plan or a recipe really changed.
- **Invite link** uses `TAILNET_HOST` when it is set, so the shared link always uses the tailnet address.

