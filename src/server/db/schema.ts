// SQLite schema (plan §3). UUIDs are text, timestamps are epoch ms, dates are
// ISO "YYYY-MM-DD" text, booleans are integers, string arrays are JSON text.

import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => integer("created_at").notNull().$defaultFn(() => Date.now());

export const users = sqliteTable("users", {
  id: id(),
  /** stored lowercased, so uniqueness is case-insensitive (AC-1a) */
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /** sha256 of the random cookie token; the token itself is never stored */
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    username: text("username").notNull(),
    attemptedAt: integer("attempted_at").notNull(),
  },
  (t) => [index("login_attempts_user_idx").on(t.username, t.attemptedAt)],
);

export const households = sqliteTable("households", {
  id: id(),
  name: text("name").notNull(),
  householdSize: integer("household_size").notNull().default(2),
  /** ISO weekday, 1 = Monday */
  weekStart: integer("week_start").notNull().default(1),
  inviteCode: text("invite_code").notNull().unique(),
  createdAt: createdAt(),
});

/** one row per user: the primary key enforces one household per user (AC-6) */
export const members = sqliteTable(
  "members",
  {
    userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    householdId: text("household_id").notNull().references(() => households.id),
    joinedAt: createdAt(),
  },
  (t) => [index("members_household_idx").on(t.householdId)],
);

export const recipes = sqliteTable(
  "recipes",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id),
    title: text("title").notNull(),
    servings: integer("servings").notNull(),
    sourceUrl: text("source_url"),
    /** path relative to DATA_DIR/photos */
    sourcePhoto: text("source_photo"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull().$defaultFn(() => Date.now()),
  },
  (t) => [index("recipes_household_idx").on(t.householdId)],
);

export const recipeIngredients = sqliteTable(
  "recipe_ingredients",
  {
    id: id(),
    recipeId: text("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    rawText: text("raw_text").notNull(),
    parsed: integer("parsed", { mode: "boolean" }).notNull(),
    qty: real("qty"),
    qtyLow: real("qty_low"),
    unit: text("unit"),
    itemName: text("item_name"),
    note: text("note"),
  },
  (t) => [index("recipe_ingredients_recipe_idx").on(t.recipeId)],
);

/** keyed by date, so changing the week start only regroups (AC-45) */
export const plannedDinners = sqliteTable(
  "planned_dinners",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id),
    date: text("date").notNull(),
    recipeId: text("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    servings: integer("servings").notNull(),
  },
  (t) => [uniqueIndex("planned_dinners_household_date").on(t.householdId, t.date)],
);

export const groceryLists = sqliteTable(
  "grocery_lists",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    planHash: text("plan_hash").notNull(),
    generatedAt: integer("generated_at").notNull(),
  },
  (t) => [uniqueIndex("grocery_lists_household_start").on(t.householdId, t.startDate)],
);

export const groceryItems = sqliteTable(
  "grocery_items",
  {
    id: id(),
    listId: text("list_id").notNull().references(() => groceryLists.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["recipe", "manual", "unparsed"] }).notNull(),
    itemKey: text("item_key"),
    displayName: text("display_name").notNull(),
    /** rounded base-unit amount (g, ml, count) for recipe lines */
    qty: real("qty"),
    displayQty: text("display_qty"),
    unit: text("unit"),
    dimension: text("dimension"),
    aisle: text("aisle").notNull(),
    /** JSON array of recipe titles (AC-47) */
    sources: text("sources").notNull().default("[]"),
    toTaste: integer("to_taste", { mode: "boolean" }).notNull().default(false),
    /** a staple: shown in the collapsed "Haves altid" section (AC-40) */
    isStaple: integer("is_staple", { mode: "boolean" }).notNull().default(false),
    checked: integer("checked", { mode: "boolean" }).notNull().default(false),
    position: integer("position").notNull(),
  },
  (t) => [index("grocery_items_list_idx").on(t.listId)],
);

export const aisleOverrides = sqliteTable(
  "aisle_overrides",
  {
    householdId: text("household_id").notNull().references(() => households.id),
    itemKey: text("item_key").notNull(),
    aisle: text("aisle").notNull(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.itemKey] })],
);

export const staples = sqliteTable(
  "staples",
  {
    householdId: text("household_id").notNull().references(() => households.id),
    itemKey: text("item_key").notNull(),
    displayName: text("display_name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.itemKey] })],
);

