import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/passwords";

describe("passwords (AC-1a)", () => {
  it("hashes with argon2id and a salt", async () => {
    const a = await hashPassword("hemmelig123");
    const b = await hashPassword("hemmelig123");
    expect(a).toMatch(/^\$argon2id\$/);
    expect(a).not.toBe(b); // salted
    expect(a).not.toContain("hemmelig123");
  });

  it("verifies only the right password", async () => {
    const h = await hashPassword("hemmelig123");
    expect(await verifyPassword(h, "hemmelig123")).toBe(true);
    expect(await verifyPassword(h, "forkert")).toBe(false);
    expect(await verifyPassword("garbage", "x")).toBe(false);
  });
});
