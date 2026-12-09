import {
  faceKey,
  resolveBoxerFace,
  resolvedFaceColors,
  type BoxerFaceSpec,
} from "../../data/boxerFaces";

const SIZE_CLASS = {
  sm: "w-12",
  md: "w-[140px]",
  lg: "w-[180px]",
} as const;

/** Layered 2D cartoon face from part spec (or legacy faceId / stable id). */
export function BoxerFacePortrait({
  face,
  faceId,
  boxerId,
  className = "",
  size = "md",
  testId = "boxer-face-portrait",
}: {
  face?: Partial<BoxerFaceSpec> | null;
  faceId?: string | null;
  /** Used to derive a stable face when neither face nor faceId is set. */
  boxerId?: string | null;
  className?: string;
  size?: keyof typeof SIZE_CLASS;
  testId?: string;
}) {
  const spec = resolveBoxerFace({ id: boxerId, face, faceId });
  const parts = resolvedFaceColors(spec);
  const browColor = parts.hair;
  const featureStroke = "#5a3a28";

  return (
    <div
      className={`mx-auto flex aspect-square ${SIZE_CLASS[size]} items-center justify-center overflow-hidden rounded-full border border-white/20 bg-gradient-to-b from-white/10 to-black/40 ${className}`}
      data-testid={testId}
      data-face-id={faceKey(spec)}
      aria-label="Cara del boxeador"
      role="img"
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <circle cx="50" cy="54" r="30" fill={parts.skin} />
        {(parts.beard.paths ?? []).map((d, i) => (
          <path key={`beard-${i}`} d={d} fill={parts.hair} opacity={0.85} />
        ))}
        {(parts.hairStyle.paths ?? []).map((d, i) => (
          <path key={`hair-${i}`} d={d} fill={parts.hair} />
        ))}
        <circle cx="40" cy="52" r="3.2" fill={parts.eyes} />
        <circle cx="60" cy="52" r="3.2" fill={parts.eyes} />
        {(parts.brows.strokes ?? []).map((s, i) => (
          <path
            key={`brow-${i}`}
            d={s.d}
            fill="none"
            stroke={browColor}
            strokeWidth={s.width ?? 2}
            strokeLinecap={s.linecap ?? "round"}
          />
        ))}
        {(parts.nose.strokes ?? []).map((s, i) => (
          <path
            key={`nose-${i}`}
            d={s.d}
            fill="none"
            stroke={featureStroke}
            strokeWidth={s.width ?? 1.6}
            strokeLinecap={s.linecap ?? "round"}
          />
        ))}
        {(parts.mouth.strokes ?? []).map((s, i) => (
          <path
            key={`mouth-${i}`}
            d={s.d}
            fill="none"
            stroke={featureStroke}
            strokeWidth={s.width ?? 2}
            strokeLinecap={s.linecap ?? "round"}
          />
        ))}
        {(parts.scar.strokes ?? []).map((s, i) => (
          <path
            key={`scar-${i}`}
            d={s.d}
            fill="none"
            stroke="#8b3a3a"
            strokeWidth={s.width ?? 1.4}
            strokeLinecap={s.linecap ?? "round"}
            opacity={0.85}
          />
        ))}
      </svg>
    </div>
  );
}
