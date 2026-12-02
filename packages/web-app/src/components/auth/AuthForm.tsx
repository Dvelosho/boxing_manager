import type { FormEvent, ReactNode } from "react";
import { Button } from "../common/Button";

type Props = {
  title: string;
  subtitle: string;
  onSubmit: (e: FormEvent) => void;
  onGoogle: () => void;
  submitting: boolean;
  error: string | null;
  children: ReactNode;
  footer: ReactNode;
  submitLabel: string;
  /** Label for the Google OAuth button (default: Continuar con Google). */
  googleLabel?: string;
};

export function AuthForm({
  title,
  subtitle,
  onSubmit,
  onGoogle,
  submitting,
  error,
  children,
  footer,
  submitLabel,
  googleLabel = "Continuar con Google",
}: Props) {
  return (
    <div className="auth-screen mx-auto flex min-h-dvh max-w-lg flex-col px-4 py-8">
      <div className="mb-8">
        <p className="font-display text-3xl tracking-wide text-brand">
          Boxing Manager
        </p>
        <h1 className="mt-4 font-display text-2xl">{title}</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{subtitle}</p>
      </div>

      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        {children}
        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Espera…" : submitLabel}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-[var(--color-muted)]">
        <span className="h-px flex-1 bg-white/10" />
        o
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={submitting}
        onClick={onGoogle}
        data-testid="auth-google"
      >
        {googleLabel}
      </Button>

      <p className="mt-8 text-center text-sm text-[var(--color-muted)]">
        {footer}
      </p>
    </div>
  );
}

export function AuthField({
  id,
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  required = true,
  placeholder,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm" htmlFor={id}>
      <span className="font-semibold">{label}</span>
      <input
        id={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3 text-base text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
      />
    </label>
  );
}
