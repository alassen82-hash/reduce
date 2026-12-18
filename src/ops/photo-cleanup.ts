// Daily clean-up (T56): recipe photos that no recipe uses are deleted once they
// are over 24 h old. A photo is saved when it's imported, before the recipe is,
// so a cancelled import leaves a photo behind.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const PHOTO_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function cleanupPhotos(opts: { dataDir: string; now?: number; minAgeMs?: number }): { deleted: string[] } {
  const now = opts.now ?? Date.now();
  const minAge = opts.minAgeMs ?? 24 * 60 * 60 * 1000;
  const root = path.join(opts.dataDir, "photos");
  if (!fs.existsSync(root)) return { deleted: [] };

  const db = new Database(path.join(opts.dataDir, "app.db"), { readonly: true, fileMustExist: true });
  let used: Set<string>;
  try {
    const rows = db.prepare("select source_photo as p from recipes where source_photo is not null").all() as { p: string }[];
    used = new Set(rows.map((r) => r.p));
  } finally {
    db.close();
  }

  const deleted: string[] = [];
  for (const household of fs.readdirSync(root, { withFileTypes: true })) {
    if (!household.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(root, household.name), { withFileTypes: true })) {
      if (!file.isFile() || !PHOTO_RE.test(file.name)) continue;
      const rel = `${household.name}/${file.name}`;
      const abs = path.join(root, household.name, file.name);
      if (used.has(rel) || now - fs.statSync(abs).mtimeMs < minAge) continue;
      fs.rmSync(abs);
      deleted.push(rel);
    }
  }
  return { deleted: deleted.sort() };
}
