/** Lightweight placeholder while a lazy route or Pixi chunk loads. */
export function RouteFallback({ label = "Cargando…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center px-4 text-sm text-[var(--color-muted)]"
      role="status"
      aria-live="polite"
      data-testid="route-fallback"
    >
      {label}
    </div>
  );
}
