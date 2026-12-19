"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/server/auth";
import { generateList } from "@/server/lists";
import {
  addManualItem, addStaple, deleteItem, removeStaple, restoreStapleItem, setAisle, toggleItem,
} from "@/server/list-items";

const refresh = () => revalidatePath("/", "layout");

export async function generateListAction(start: string): Promise<void> {
  const { householdId } = await requireMember();
  const res = generateList(householdId, String(start));
  refresh();
  redirect(res.ok ? `/list/${start}` : "/list");
}

export async function toggleItemAction(itemId: string): Promise<void> {
  const { householdId } = await requireMember();
  toggleItem(householdId, String(itemId));
  refresh();
}

export async function addManualItemAction(listId: string, text: string): Promise<{ ok: boolean }> {
  const { householdId } = await requireMember();
  const res = addManualItem(householdId, String(listId), String(text ?? ""));
  refresh();
  return { ok: res.ok };
}

export async function deleteItemAction(itemId: string): Promise<void> {
  const { householdId } = await requireMember();
  deleteItem(householdId, String(itemId));
  refresh();
}

export async function setAisleAction(itemKey: string, aisle: string): Promise<void> {
  const { householdId } = await requireMember();
  setAisle(householdId, { itemKey: String(itemKey), aisle: String(aisle) });
  refresh();
}

export async function addStapleAction(itemKey: string, displayName: string): Promise<void> {
  const { householdId } = await requireMember();
  addStaple(householdId, { itemKey: String(itemKey), displayName: String(displayName) });
  refresh();
}

export async function removeStapleAction(itemKey: string): Promise<void> {
  const { householdId } = await requireMember();
  removeStaple(householdId, String(itemKey));
  refresh();
}

export async function restoreStapleItemAction(itemId: string): Promise<void> {
  const { householdId } = await requireMember();
  restoreStapleItem(householdId, String(itemId));
  refresh();
}
