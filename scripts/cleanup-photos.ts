// Deletes recipe photos no recipe uses, once they are over 24 h old: npm run cleanup-photos
import path from "node:path";
import { loadEnv } from "./env";
import { cleanupPhotos } from "@/ops/photo-cleanup";

loadEnv();
const dataDir = path.resolve(process.env.DATA_DIR ?? "data");

try {
  const res = cleanupPhotos({ dataDir });
  console.log(`Ubrugte fotos slettet: ${res.deleted.length}`);
} catch (err) {
  console.error("Oprydning fejlede:", err);
  process.exit(1);
}
