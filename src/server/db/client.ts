import "server-only";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

type Handle = { db: Db; sqlite: Database.Database; file: string };
let handle: Handle | null = null;

/** Folder for the database, photos and backups (git-ignored). */
export function dataDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? path.join(process.cwd(), "data"));
}

export function migrationsDir(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "db", "migrations");
}

export function openDb(file: string): Handle {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: migrationsDir() });
  return { db, sqlite, file };
}

export function getDb(): Db {
  if (!handle) handle = openDb(path.join(dataDir(), "app.db"));
  return handle.db;
}

export function getSqlite(): Database.Database {
  getDb();
  return handle!.sqlite;
}

/** Tests only: close the current database so the next getDb() opens DATA_DIR afresh. */
export function closeDb(): void {
  handle?.sqlite.close();
  handle = null;
}
