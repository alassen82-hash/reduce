import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { dataDir } from "./db/client";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export type PhotoType = "image/jpeg" | "image/png" | "image/webp";
const EXT: Record<PhotoType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const TYPE_BY_EXT: Record<string, PhotoType> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Check the bytes themselves, not the client-sent type. */
export function sniffImageType(buf: Buffer): PhotoType | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function photosRoot(): string {
  return path.join(dataDir(), "photos");
}

/** Saves the photo; returns its path relative to the photos folder: "{householdId}/{uuid}.jpg". */
export function savePhoto(householdId: string, bytes: Buffer, type: PhotoType): string {
  const rel = `${householdId}/${randomUUID()}.${EXT[type]}`;
  const abs = path.join(photosRoot(), rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, bytes);
  return rel;
}

const FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/** Is this a well-formed photo path belonging to this household? */
export function isOwnPhotoPath(householdId: string, rel: string): boolean {
  const parts = rel.split("/");
  return parts.length === 2 && parts[0] === householdId && FILE_RE.test(parts[1]!);
}

/** Absolute file path for a photo of this household, or null. Never leaves the household folder. */
export function photoFile(householdId: string, rel: string): string | null {
  if (!isOwnPhotoPath(householdId, rel)) return null;
  const abs = path.join(photosRoot(), rel);
  return fs.existsSync(/*turbopackIgnore: true*/ abs) ? abs : null;
}

export function deletePhoto(householdId: string, rel: string): void {
  const abs = photoFile(householdId, rel);
  if (abs) fs.rmSync(abs, { force: true });
}

/** GET /photos/[...path] for a member of `householdId` (null = not a member). */
export function servePhoto(householdId: string | null, segments: string[]): Response {
  const notFound = () => new Response("Not found", { status: 404 });
  if (!householdId) return notFound();
  const rel = segments.map((s) => decodeURIComponent(s)).join("/");
  const abs = photoFile(householdId, rel);
  if (!abs) return notFound();
  const ext = rel.split(".").pop()!;
  return new Response(new Uint8Array(fs.readFileSync(/*turbopackIgnore: true*/ abs)), {
    headers: {
      "content-type": TYPE_BY_EXT[ext]!,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
