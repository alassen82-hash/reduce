import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "soft" | "outline" | "danger" | "ghost" | "accent";

const VARIANT: Record<Variant, string> = {
  primary: "bg-primary text-white hover:brightness-110",
  soft: "bg-primary-soft text-primary",
  outline: "bg-surface text-ink border border-line",
  danger: "bg-danger text-white",
  ghost: "text-primary",
  accent: "bg-accent text-white",
};

export function buttonClass(variant: Variant = "primary", extra = "") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold transition disabled:opacity-50 ${VARIANT[variant]} ${extra}`;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button {...props} className={buttonClass(variant, className)} />;
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div {...props} className={`rounded-2xl border border-line bg-surface ${className}`} />;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {right}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  id,
  ...input
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string; id: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-[13px] font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        {...input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-12 w-full min-w-0 rounded-xl border bg-surface px-3.5 text-[15px] text-ink outline-none focus:border-primary focus:ring-1 focus:ring-primary ${
          error ? "border-danger" : "border-line"
        } ${input.className ?? ""}`}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function ErrorBox({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col gap-0.5 rounded-xl bg-danger-soft p-3">
      <p className="text-sm font-semibold text-danger">{title}</p>
      {children ? <p className="text-[13px] text-[#7a2b24]">{children}</p> : null}
    </div>
  );
}

export function PageHeader({ title, right, children }: { title: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 px-5 pb-3 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-tight text-ink">{title}</h1>
        {right}
      </div>
      {children}
    </header>
  );
}
