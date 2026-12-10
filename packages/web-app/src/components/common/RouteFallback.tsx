/** Visible placeholder while a lazy route or Pixi chunk loads. */
export function RouteFallback({
  label = "Cargando sección…",
}: {
  label?: string;
}) {
  return (
    <div
      className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-3 px-4 py-10"
      role="status"
      aria-live="polite"
      data-testid="route-fallback"
    >
      <p className="font-display text-lg tracking-wide text-brand">
        Mochero Boxing Manager
      </p>
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-brand"
        aria-hidden
      />
      <p className="text-sm font-semibold text-white">{label}</p>
      <p className="text-xs text-[var(--color-muted)]">
        Un momento, estamos preparando la pantalla.
      </p>
    </div>
  );
}
