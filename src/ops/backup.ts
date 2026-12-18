// Nightly backup (plan §1, T53): a consistent SQLite copy with VACUUM INTO, an
// incremental copy of the photos folder, and pruning of copies older than 14 days.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

/** Backup folders are named like 2026-12-17_030000 (local time). */
export const BACKUP_NAME_RE = /^(\d{4})-(\d{2})-(\d{2})_\d{6}$/;

export type BackupOptions = {
  dataDir: string;
  backupDir: string;
  now?: Date;
  keepDays?: number;
};

export type BackupResult = { folder: string; photosCopied: number; deleted: string[] };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function folderName(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Copies photos the backup doesn't have yet (or that changed size). */
function copyPhotos(from: string, to: string): number {
  if (!fs.existsSync(from)) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copied += copyPhotos(src, dest);
    } else if (entry.isFile()) {
      const exists = fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size;
      if (!exists) {
        fs.mkdirSync(to, { recursive: true });
        fs.copyFileSync(src, dest);
        copied++;
      }
    }
  }
  return copied;
}

/** Deletes backup folders (and only those) dated more than `keepDays` before `now`. */
function prune(backupDir: string, now: Date, keepDays: number): string[] {
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - keepDays);
  const deleted: string[] = [];
  for (const entry of fs.readdirSync(backupDir, { withFileTypes: true })) {
    const m = entry.isDirectory() ? entry.name.match(BACKUP_NAME_RE) : null;
    if (!m) continue;
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (date < cutoff) {
      fs.rmSync(path.join(backupDir, entry.name), { recursive: true, force: true });
      deleted.push(entry.name);
    }
  }
  return deleted.sort();
}

export function runBackup(opts: BackupOptions): BackupResult {
  const now = opts.now ?? new Date();
  const keepDays = opts.keepDays ?? 14;
  const dbFile = path.join(opts.dataDir, "app.db");
  if (!fs.existsSync(dbFile)) throw new Error(`Database not found: ${dbFile}`);

  const folder = path.join(opts.backupDir, folderName(now));
  if (fs.existsSync(folder)) throw new Error(`Backup folder already exists: ${folder}`);
  fs.mkdirSync(folder, { recursive: true });

  // VACUUM INTO reads one consistent snapshot, even while the app is writing
  const db = new Database(dbFile, { fileMustExist: true });
  try {
    db.pragma("busy_timeout = 10000");
    db.prepare("VACUUM INTO ?").run(path.join(folder, "app.db"));
  } finally {
    db.close();
  }

  const photosCopied = copyPhotos(path.join(opts.dataDir, "photos"), path.join(opts.backupDir, "photos"));
  const deleted = prune(opts.backupDir, now, keepDays);
  return { folder, photosCopied, deleted };
}
