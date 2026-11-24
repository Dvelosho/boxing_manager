type Props = {
  value: number;
  max: number;
  label?: string;
  /** CSS color or preset: hp | energy | eq */
  tone?: "hp" | "energy" | "eq" | string;
  blinkBelow?: number;
  className?: string;
};

function toneColor(tone: string): string {
  if (tone === "hp") return "var(--hp, #2e7d32)";
  if (tone === "energy") return "#1565c0";
  if (tone === "eq") return "#ef6c00";
  return tone;
}

function hpGradient(ratio: number): string {
  if (ratio > 0.55) return "#2e7d32";
  if (ratio > 0.3) return "#f9a825";
  return "#c62828";
}

export function ProgressBar({
  value,
  max,
  label,
  tone = "hp",
  blinkBelow = 0.3,
  className = "",
}: Props) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const color = tone === "hp" ? hpGradient(ratio) : toneColor(tone);
  const blink = ratio < blinkBelow && (tone === "energy" || tone === "eq");

  return (
    <div className={`w-full ${className}`} role="group" aria-label={label}>
      {label ? (
        <div className="mb-0.5 flex justify-between text-[11px] uppercase tracking-wide text-[var(--color-muted)]">
          <span>{label}</span>
          <span>
            {Math.round(value)}/{Math.round(max)}
          </span>
        </div>
      ) : null}
      <div className="h-2.5 w-full overflow-hidden rounded-sm bg-white/10">
        <div
          className={`h-full transition-[width] duration-150 ${blink ? "blink-low" : ""}`}
          style={{ width: `${ratio * 100}%`, backgroundColor: color }}
          role="progressbar"
          aria-valuenow={Math.round(value)}
          aria-valuemin={0}
          aria-valuemax={Math.round(max)}
        />
      </div>
    </div>
  );
}
