"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteRecipeAction } from "@/app/actions/recipes";
import { ConfirmDialog } from "@/components/Sheet";
import { Button } from "@/components/ui";
import { formatLongDate } from "@/domain/weeks";
import { t } from "@/i18n/da";

function joinDates(dates: string[]): string {
  const words = dates.map((d) => formatLongDate(d).toLowerCase());
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} og ${words.at(-1)}` : words[0]!;
}

export function DeleteRecipe({ id }: { id: string }) {
  const [step, setStep] = useState<"idle" | "confirm" | "planned">("idle");
  const [dates, setDates] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const run = (confirm: boolean) =>
    startTransition(async () => {
      const res = await deleteRecipeAction(id, confirm);
      if (res?.needsConfirm) {
        setDates(res.dates);
        setStep("planned");
      }
    });

  return (
    <>
      <Button type="button" variant="outline" className="w-full text-danger" onClick={() => setStep("confirm")}>
        <Trash2 size={16} aria-hidden />{t("recipes.delete")}
      </Button>
      <ConfirmDialog
        open={step === "confirm"}
        title={t("recipes.delete")}
        body={t("recipes.deleteConfirmPlain")}
        confirmLabel={t("common.delete")}
        pending={pending}
        onCancel={() => setStep("idle")}
        onConfirm={() => run(false)}
      />
      <ConfirmDialog
        open={step === "planned"}
        title={t("recipes.delete")}
        body={dates.length ? t("recipes.deleteConfirm", { dates: joinDates(dates) }) : undefined}
        confirmLabel={t("common.delete")}
        pending={pending}
        onCancel={() => setStep("idle")}
        onConfirm={() => run(true)}
      />
    </>
  );
}
