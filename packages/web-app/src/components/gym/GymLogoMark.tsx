import {
  findSilhouette,
  gymLogoForId,
  layerPositionStyle,
  normalizeGymLogo,
  type GymLogoLayer,
  type GymLogoSpec,
} from "../../data/gymLogo";

const SIZE_CLASS = {
  sm: "h-10 w-10",
  md: "h-14 w-14",
  lg: "h-20 w-20",
} as const;

function LayerVisual({ layer }: { layer: GymLogoLayer }) {
  const sil = findSilhouette(layer.sourceId);
  const pos = layerPositionStyle(layer);
  const hasContent = Boolean(layer.imageUrl) || Boolean(sil && sil.paths.length > 0);
  if (!hasContent) return null;

  return (
    <div
      className="pointer-events-none absolute h-[90%] w-[90%]"
      style={{
        left: pos.left,
        top: pos.top,
        transform: pos.transform,
      }}
      aria-hidden
    >
      {layer.imageUrl ? (
        <img
          src={layer.imageUrl}
          alt=""
          className="h-full w-full object-contain"
          draggable={false}
        />
      ) : sil && sil.paths.length > 0 ? (
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
          {sil.paths.map((d, i) => (
            <path key={i} d={d} fill={layer.color || "#fff"} />
          ))}
        </svg>
      ) : null}
    </div>
  );
}

/**
 * Compact gym shield for result screens and lists.
 * Falls back to a stable generated logo from `fallbackId` when no spec is set.
 */
export function GymLogoMark({
  logo,
  logoUrl,
  fallbackId,
  size = "md",
  className = "",
  testId = "gym-logo-mark",
  label = "Escudo del gym",
}: {
  logo?: GymLogoSpec | null;
  /** Legacy flattened URL when layered logo is absent. */
  logoUrl?: string | null;
  /** Seed for a generated shield (rival gym until parallel PR lands). */
  fallbackId?: string | null;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
  testId?: string;
  label?: string;
}) {
  const spec: GymLogoSpec | null = logo
    ? normalizeGymLogo(logo)
    : fallbackId
      ? gymLogoForId(fallbackId)
      : null;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border border-white/15 bg-gradient-to-b from-black/50 to-black/80 ${SIZE_CLASS[size]} ${className}`}
      data-testid={testId}
      role="img"
      aria-label={label}
    >
      {spec ? (
        spec.layers.map((layer, i) => <LayerVisual key={i} layer={layer} />)
      ) : logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="h-full w-full object-contain p-1"
          draggable={false}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[10px] text-[var(--color-muted)]">
          Gym
        </span>
      )}
    </div>
  );
}
