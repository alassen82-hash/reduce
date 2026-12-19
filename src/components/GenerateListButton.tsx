"use client";

import { useTransition } from "react";
import { RefreshCw, ShoppingCart } from "lucide-react";
import { generateListAction } from "@/app/actions/lists";
import { Button } from "./ui";

export function GenerateListButton({ start, label, variant = "primary", compact = false }: { start: string; label: string; variant?: "primary" | "accent"; compact?: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      disabled={pending}
      onClick={() => startTransition(() => generateListAction(start))}
      className={compact ? "min-h-9 shrink-0 rounded-full px-3.5 text-[13px]" : "h-[52px] w-full text-base"}
    >
      {compact ? <RefreshCw size={14} aria-hidden className={pending ? "animate-spin" : ""} /> : <ShoppingCart size={18} aria-hidden />}
      {label}
    </Button>
  );
}
