"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Image as ImageIcon, Link2, Loader2, PencilLine, X } from "lucide-react";
import { importPhotoAction, importUrlAction } from "@/app/actions/recipes";
import { RecipeForm, type RecipeFormInitial } from "@/components/RecipeForm";
import { Button, Card, ErrorBox } from "@/components/ui";
import { t, type I18nKey } from "@/i18n/da";
import type { ImportError } from "@/import/import-recipe";

const ERRORS: Record<ImportError, [I18nKey, I18nKey | null]> = {
  "invalid-url": ["import.invalidUrl", null],
  "fetch-failed": ["import.fetchFailed", "import.fetchFailedBody"],
  "not-found": ["import.notFound", "import.notFoundBody"],
  unavailable: ["import.unavailable", "import.unavailableBody"],
  "not-configured": ["import.notConfigured", "import.notConfiguredBody"],
  "bad-photo": ["import.badPhotoTitle", "import.badPhoto"],
};

/** Shrink to at most 2000 px on the long side and re-encode as JPEG (plan §4.8). */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // the browser can't decode it (e.g. HEIC); the server decides
  }
}

export function ImportScreen() {
  const router = useRouter();
  const [error, setError] = useState<ImportError | null>(null);
  const [draft, setDraft] = useState<RecipeFormInitial | null>(null);
  const [pending, startTransition] = useTransition();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  if (draft) return <RecipeForm initial={draft} onCancel={() => setDraft(null)} />;

  function fromUrl(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // read the field itself: it may have been filled before hydration
    const url = String(new FormData(e.currentTarget).get("url") ?? "");
    setError(null);
    startTransition(async () => {
      const res = await importUrlAction(url);
      if (res.ok) setDraft(res.draft);
      else setError(res.error);
    });
  }

  function fromPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    startTransition(async () => {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(file), "photo.jpg");
      const res = await importPhotoAction(form);
      if (res.ok) setDraft(res.draft);
      else setError(res.error);
    });
  }

  const [errTitle, errBody] = error ? ERRORS[error] : [null, null];

  return (
    <main className="flex flex-col gap-4 px-5 pb-8 pt-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => router.push("/recipes")} aria-label={t("common.close")} className="-ml-2 flex h-10 w-10 items-center justify-center">
          <X size={22} aria-hidden />
        </button>
        <h1 className="text-lg font-semibold">{t("import.title")}</h1>
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Link2 size={18} className="text-primary" aria-hidden />{t("import.fromLink")}</h2>
        <form onSubmit={fromUrl} className="flex flex-col gap-3">
          <label htmlFor="import-url" className="sr-only">{t("import.urlLabel")}</label>
          <input
            id="import-url"
            name="url"
            type="text"
            autoCapitalize="none"
            spellCheck={false}
            required
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            className="h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3.5 text-[15px] focus:border-primary"
          />
          <Button type="submit" disabled={pending}>{t("import.fetch")}</Button>
        </form>
      </Card>

      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />{t("import.or")}<span className="h-px flex-1 bg-line" />
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Camera size={18} className="text-primary" aria-hidden />{t("import.fromPhoto")}</h2>
        <p className="text-[13px] text-muted">{t("import.photoHint")}</p>
        <div className="flex gap-2.5">
          <Button type="button" variant="soft" className="flex-1" disabled={pending} onClick={() => camera.current?.click()}>
            <Camera size={16} aria-hidden />{t("import.takePhoto")}
          </Button>
          <Button type="button" variant="soft" className="flex-1" disabled={pending} onClick={() => gallery.current?.click()}>
            <ImageIcon size={16} aria-hidden />{t("import.choosePhoto")}
          </Button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={fromPhoto} data-testid="photo-camera" />
        <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={fromPhoto} data-testid="photo-file" />
      </Card>

      {pending ? (
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" aria-hidden />{t("import.working")}
        </p>
      ) : null}
      {errTitle ? <ErrorBox title={t(errTitle)}>{errBody ? t(errBody) : null}</ErrorBox> : null}

      <button
        type="button"
        onClick={() => setDraft({ title: "", servings: null, lines: [], sourceUrl: null, sourcePhoto: null })}
        className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-primary"
      >
        <PencilLine size={16} aria-hidden />{t("import.manual")}
      </button>
    </main>
  );
}
