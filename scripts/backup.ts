// Nightly backup: npm run backup
// Target folder: BACKUP_DIR in .env.local (for example a OneDrive or USB folder), default data/backups.
import path from "node:path";
import { loadEnv } from "./env";
import { runBackup } from "@/ops/backup";

loadEnv();
const dataDir = path.resolve(process.env.DATA_DIR ?? "data");
const backupDir = path.resolve(process.env.BACKUP_DIR ?? path.join(dataDir, "backups"));

try {
  const res = runBackup({ dataDir, backupDir });
  console.log(`Backup: ${res.folder}`);
  console.log(`Nye fotos kopieret: ${res.photosCopied}`);
  if (res.deleted.length) console.log(`Slettet (ældre end 14 dage): ${res.deleted.join(", ")}`);
} catch (err) {
  console.error("Backup fejlede:", err);
  process.exit(1);
}
