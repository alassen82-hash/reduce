// Every test gets a fresh, migrated SQLite database in its own temp folder.
import { afterEach, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb } from "@/server/db/client";

let dir: string | null = null;

beforeEach(() => {
  closeDb();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "madplan-test-"));
  process.env.DATA_DIR = dir;
});

afterEach(() => {
  closeDb();
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = null;
});
