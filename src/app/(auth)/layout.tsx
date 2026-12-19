import { UtensilsCrossed } from "lucide-react";
import { t } from "@/i18n/da";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-7 px-6 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-primary">
          <UtensilsCrossed size={30} className="text-white" aria-hidden />
        </div>
        <p className="text-[26px] font-bold text-ink">{t("app.name")}</p>
        <p className="text-[15px] text-muted">{t("app.tagline")}</p>
      </div>
      {children}
    </main>
  );
}
