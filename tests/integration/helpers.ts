import { createAccount } from "@/server/accounts";
import { createHousehold } from "@/server/households";

let counter = 0;

export async function seedUser(name = "user") {
  counter += 1;
  const username = `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}user${counter}`;
  const res = await createAccount({ username, displayName: `${name} ${counter}`, password: "hemmelig123" });
  if (!res.ok) throw new Error("seedUser failed: " + JSON.stringify(res.errors));
  return { userId: res.userId, username };
}

export async function seedMember(householdName = "Familien Test") {
  const user = await seedUser("m");
  const res = await createHousehold(user.userId, { name: householdName });
  if (!res.ok) throw new Error("seedMember failed");
  return { ...user, householdId: res.household.id, inviteCode: res.household.inviteCode };
}
