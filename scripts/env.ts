// Scripts run outside Next.js, so load .env.local (API key, BACKUP_DIR, DATA_DIR) ourselves.
import fs from "node:fs";
import path from "node:path";

export function loadEnv(): void {
  const file = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
