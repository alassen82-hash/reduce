import { getCurrentUser } from "@/server/auth";
import { getMembership } from "@/server/households";
import { servePhoto } from "@/server/photos";

// Recipe photos are only served to members of the household that owns them (AC-8).
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const user = await getCurrentUser();
  const householdId = user ? (getMembership(user.id)?.householdId ?? null) : null;
  return servePhoto(householdId, path);
}
