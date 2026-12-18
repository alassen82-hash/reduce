import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { runBackup, BACKUP_NAME_RE } from "@/ops/backup";
import { cleanupPhotos } from "@/ops/photo-cleanup";
import { dataDir, getSqlite } from "@/server/db/client";
import { saveRecipe } from "@/server/recipes";
import { savePhoto } from "@/server/photos";
import { seedMember } from "./helpers";

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 3)]);

function count(db: Database.Database, table: string): number {
  return (db.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;
}

describe("backup (operations)", () => {
  it("makes a consistent copy of the live database that opens with the same rows", async () => {
    const m = await seedMember();
    saveRecipe(m.householdId, m.userId, { title: "Lasagne", servings: 4, lines: [{ raw: "1 kg kartofler" }] });
    const live = getSqlite();

    // a second connection is in the middle of a write while the backup runs
    const writer = new Database(path.join(dataDir(), "app.db"));
    writer.exec("BEGIN IMMEDIATE");
    writer.prepare("insert into login_attempts (username, attempted_at) values ('x', 1)").run();

    const backupDir = path.join(dataDir(), "backups");
    const res = runBackup({ dataDir: dataDir(), backupDir, now: new Date("2026-12-17T03:00:00") });
    writer.exec("ROLLBACK");
    writer.close();

    expect(path.basename(res.folder)).toBe("2026-12-17_030000");
    const copy = new Database(path.join(res.folder, "app.db"), { readonly: true });
    expect((copy.pragma("integrity_check", { simple: true }) as string)).toBe("ok");
    for (const table of ["users", "households", "members", "recipes", "recipe_ingredients"]) {
      expect(count(copy, table)).toBe(count(live, table));
    }
    expect(count(copy, "login_attempts")).toBe(0); // the uncommitted write is not in the copy
    copy.close();
  });

  it("copies new photos and keeps the ones already copied", async () => {
    const m = await seedMember();
    const backupDir = path.join(dataDir(), "backups");
    const first = savePhoto(m.householdId, JPEG, "image/jpeg");
    runBackup({ dataDir: dataDir(), backupDir, now: new Date("2026-12-16T03:00:00") });
    const second = savePhoto(m.householdId, JPEG, "image/jpeg");
    const res = runBackup({ dataDir: dataDir(), backupDir, now: new Date("2026-12-17T03:00:00") });
    expect(fs.existsSync(path.join(backupDir, "photos", first))).toBe(true);
    expect(fs.existsSync(path.join(backupDir, "photos", second))).toBe(true);
    expect(res.photosCopied).toBe(1);
  });

  it("deletes backups older than 14 days and leaves everything else alone", async () => {
    await seedMember();
    const backupDir = path.join(dataDir(), "backups");
    const old = path.join(backupDir, "2026-11-30_030000");
    const recent = path.join(backupDir, "2026-12-05_030000");
    const unrelated = path.join(backupDir, "keep-me");
    for (const dir of [old, recent, unrelated]) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(old, "app.db"), "old");

    const res = runBackup({ dataDir: dataDir(), backupDir, now: new Date("2026-12-17T03:00:00") });
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(recent)).toBe(true);
    expect(fs.existsSync(unrelated)).toBe(true);
    expect(res.deleted).toEqual(["2026-11-30_030000"]);
    expect(BACKUP_NAME_RE.test("2026-12-17_030000")).toBe(true);
  });
});

describe("photo clean-up (housekeeping)", () => {
  it("deletes photos no recipe uses once they are older than 24 h", async () => {
    const m = await seedMember();
    const used = savePhoto(m.householdId, JPEG, "image/jpeg");
    const orphanOld = savePhoto(m.householdId, JPEG, "image/jpeg");
    const orphanNew = savePhoto(m.householdId, JPEG, "image/jpeg");
    saveRecipe(m.householdId, m.userId, { title: "Foto", servings: 2, lines: [{ raw: "1 æg" }], sourcePhoto: used });

    const photos = path.join(dataDir(), "photos");
    const twoDaysAgo = new Date(Date.now() - 48 * 3600_000);
    for (const rel of [used, orphanOld]) fs.utimesSync(path.join(photos, rel), twoDaysAgo, twoDaysAgo);
    fs.writeFileSync(path.join(photos, "README.txt"), "not a photo"); // stray files are left alone

    const res = cleanupPhotos({ dataDir: dataDir() });
    expect(res.deleted).toEqual([orphanOld]);
    expect(fs.existsSync(path.join(photos, used))).toBe(true);
    expect(fs.existsSync(path.join(photos, orphanOld))).toBe(false);
    expect(fs.existsSync(path.join(photos, orphanNew))).toBe(true);
    expect(fs.existsSync(path.join(photos, "README.txt"))).toBe(true);
  });
});
