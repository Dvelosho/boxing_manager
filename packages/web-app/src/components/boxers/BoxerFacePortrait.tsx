import { useId } from "react";
import {
  faceKey,
  resolveBoxerFace,
  resolvedFaceColors,
  shadeHex,
  type BoxerFaceSpec,
  type FacePartOption,
} from "../../data/boxerFaces";
import type { FaceDamageLevel } from "../../data/faceDamage";

const SIZE_CLASS = {
  xs: "w-5",
  sm: "w-12",
  thumb: "w-16",
  md: "w-[140px]",
  lg: "w-[180px]",
  xl: "w-[220px]",
} as const;

const GOLD = "#e0b23a";

/** Layered 2D cartoon boxer face from part spec (or legacy faceId / stable id). */
export function BoxerFacePortrait({
  face,
  faceId,
  boxerId,
  className = "",
  size = "md",
  testId = "boxer-face-portrait",
  damage = 0,
}: {
  face?: Partial<BoxerFaceSpec> | null;
  faceId?: string | null;
  /** Used to derive a stable face when neither face nor faceId is set. */
  boxerId?: string | null;
  className?: string;
  size?: keyof typeof SIZE_CLASS;
  testId?: string;
  /** Post-fight bruise / cut overlays (0 = clean). */
  damage?: FaceDamageLevel | number;
}) {
  const uid = useId().replace(/:/g, "");
  const headClip = `face-head-${uid}`;
  const shadeGrad = `face-shade-${uid}`;
  const lightGrad = `face-light-${uid}`;
  const spec = resolveBoxerFace({ id: boxerId, face, faceId });
  const parts = resolvedFaceColors(spec);
  const skin = parts.skin;
  const skinShade = shadeHex(skin, -0.22);
  const skinLight = shadeHex(skin, 0.18);
  const outline = shadeHex(skin, -0.6);
  const feature = shadeHex(skin, -0.5);
  const hair = parts.hair;
  const hairDark = shadeHex(hair, hair === "#0d0a08" ? 0.25 : -0.35);
  const browColor = shadeHex(hair, -0.15);
  const headPath = parts.shape.paths?.[0] ?? "";
  const bald = !parts.hairStyle.paths?.length && !parts.hairStyle.faded?.length;

  return (
    <div
      className={`mx-auto flex aspect-square ${SIZE_CLASS[size]} items-center justify-center overflow-hidden rounded-full border border-white/20 bg-gradient-to-b from-[#3a2b4a] to-[#120d18] ${className}`}
      data-testid={testId}
      data-face-id={faceKey(spec)}
      data-face-damage={damage > 0 ? String(damage) : undefined}
      aria-label="Cara del boxeador"
      role="img"
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <defs>
          <clipPath id={headClip}>
            <path d={headPath} />
          </clipPath>
          <linearGradient id={shadeGrad} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0.5" stopColor={skinShade} stopOpacity={0} />
            <stop offset="1" stopColor={skinShade} stopOpacity={0.85} />
          </linearGradient>
          <radialGradient id={lightGrad} cx="0.4" cy="0.3" r="0.45">
            <stop offset="0" stopColor={skinLight} stopOpacity={0.6} />
            <stop offset="1" stopColor={skinLight} stopOpacity={0} />
          </radialGradient>
        </defs>

        <path
          d="M4 100 C8 90 25 85.5 38.5 83 L39 68 L61 68 L61.5 83 C75 85.5 92 90 96 100 Z"
          fill={skinShade}
          stroke={outline}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <path
          d="M39 72 C44 80 56 80 61 72 L61.3 80 C56 85 44 85 38.7 80 Z"
          fill={shadeHex(skin, -0.4)}
          opacity={0.55}
        />
        <path
          d="M41 95 C45 97 55 97 59 95"
          fill="none"
          stroke={outline}
          strokeWidth={0.8}
          opacity={0.45}
          strokeLinecap="round"
        />
        {parts.accessory.id === "cadena" && (
          <g data-face-layer="accessory">
            <path
              d="M38.6 84 C42 92.5 58 92.5 61.4 84"
              fill="none"
              stroke={GOLD}
              strokeWidth={1.6}
              strokeDasharray="1.6 0.7"
            />
            <circle cx={50} cy={92.4} r={2.2} fill={GOLD} stroke="#8a6a1c" strokeWidth={0.6} />
          </g>
        )}

        <Ear cx={26.2} skin={skin} outline={outline} />
        <Ear cx={73.8} skin={skin} outline={outline} mirror />

        <path d={headPath} fill={skin} />
        <g clipPath={`url(#${headClip})`}>
          <rect x={25} y={14} width={51} height={72} fill={`url(#${shadeGrad})`} />
          <rect x={25} y={14} width={51} height={72} fill={`url(#${lightGrad})`} />
          {parts.beard.clipToHead && (
            <BeardLayer part={parts.beard} color={hair} />
          )}
        </g>
        <path
          d={headPath}
          fill="none"
          stroke={outline}
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
        {bald && (
          <ellipse cx={42} cy={24} rx={6} ry={3} fill="#fff" opacity={0.18} />
        )}

        <Strokes items={parts.age.strokes} color={feature} opacity={0.45} />

        <Eye cx={40} iris={parts.eyes} outline={outline} />
        <Eye cx={60} iris={parts.eyes} outline={outline} />

        {!parts.beard.clipToHead && <BeardLayer part={parts.beard} color={hair} />}

        <ellipse cx={50} cy={63.2} rx={3.6} ry={1} fill={feature} opacity={0.22} />
        <Strokes items={parts.nose.strokes} color={feature} />
        <Strokes items={parts.mouth.strokes} color={feature} />
        <path
          d="M47 71.6 Q50 72.6 53 71.6"
          fill="none"
          stroke={feature}
          strokeWidth={0.9}
          strokeLinecap="round"
          opacity={0.35}
        />
        <Strokes items={parts.scar.strokes} color="#b8675e" opacity={0.9} />

        <g data-face-layer="hair">
          {(parts.hairStyle.faded ?? []).map((d, i) => (
            <path key={`hf-${i}`} d={d} fill={hair} opacity={0.5} />
          ))}
          {(parts.hairStyle.paths ?? []).map((d, i) => (
            <path
              key={`h-${i}`}
              d={d}
              fill={hair}
              stroke={hairDark}
              strokeWidth={0.9}
              strokeLinejoin="round"
            />
          ))}
          <Strokes items={parts.hairStyle.strokes} color={hairDark} />
        </g>
        <Strokes items={parts.brows.strokes} color={browColor} />

        <Accessory id={parts.accessory.id} part={parts.accessory} />
        {damage > 0 && <FaceDamageOverlays level={damage} />}
      </svg>
    </div>
  );
}

/** Bruises, swelling, cut and black eye; opacity scales with damage level. */
function FaceDamageOverlays({ level }: { level: number }) {
  const t = Math.min(1, Math.max(0, level));
  const soft = 0.25 + t * 0.55;
  const hard = 0.35 + t * 0.55;
  return (
    <g data-face-layer="damage" opacity={0.95}>
      {/* Cheek bruise */}
      <ellipse
        cx={68}
        cy={58}
        rx={7 + t * 2}
        ry={5 + t * 1.5}
        fill="#6b2a4a"
        opacity={soft}
      />
      {/* Forehead swelling */}
      <ellipse
        cx={42}
        cy={34}
        rx={6 + t * 2}
        ry={3.5 + t}
        fill="#8a4a5a"
        opacity={soft * 0.85}
      />
      {/* Black eye (left) */}
      {t >= 0.35 && (
        <g opacity={hard}>
          <ellipse cx={40} cy={50.6} rx={6.2} ry={4.2} fill="#2a1a38" opacity={0.55} />
          <ellipse cx={40} cy={49.2} rx={5.4} ry={2.2} fill="#5a2a6a" opacity={0.45} />
        </g>
      )}
      {/* Cut on brow */}
      {t >= 0.55 && (
        <path
          d="M34 44 L38 42.5 L39 44.2 L35.2 45.6 Z"
          fill="#9a3030"
          stroke="#5a1010"
          strokeWidth={0.4}
          opacity={hard}
        />
      )}
      {/* Nose / lip bruise */}
      {t >= 0.75 && (
        <ellipse
          cx={50}
          cy={66}
          rx={5}
          ry={2.8}
          fill="#7a3048"
          opacity={soft}
        />
      )}
      {/* Jaw swelling */}
      {t >= 0.55 && (
        <ellipse
          cx={32}
          cy={64}
          rx={5 + t}
          ry={4}
          fill="#6a3a48"
          opacity={soft * 0.7}
        />
      )}
    </g>
  );
}

function Strokes({
  items,
  color,
  opacity,
}: {
  items: FacePartOption["strokes"];
  color: string;
  opacity?: number;
}) {
  if (!items?.length) return null;
  return (
    <>
      {items.map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill="none"
          stroke={color}
          strokeWidth={s.width ?? 1.4}
          strokeLinecap={s.linecap ?? "round"}
          strokeLinejoin="round"
          opacity={opacity}
        />
      ))}
    </>
  );
}

function BeardLayer({ part, color }: { part: FacePartOption; color: string }) {
  return (
    <g data-face-layer="beard">
      {(part.faded ?? []).map((d, i) => (
        <path key={`bf-${i}`} d={d} fill={color} opacity={0.3} />
      ))}
      {(part.paths ?? []).map((d, i) => (
        <path key={`b-${i}`} d={d} fill={color} fillRule="evenodd" opacity={0.92} />
      ))}
    </g>
  );
}

function Ear({
  cx,
  skin,
  outline,
  mirror = false,
}: {
  cx: number;
  skin: string;
  outline: string;
  mirror?: boolean;
}) {
  const dir = mirror ? -1 : 1;
  return (
    <g>
      <ellipse cx={cx} cy={52} rx={4.2} ry={6.6} fill={skin} stroke={outline} strokeWidth={1.1} />
      <path
        d={`M${cx + 1.4 * dir} 48 C${cx - 1.6 * dir} 49 ${cx - 1.6 * dir} 55 ${cx + 1.2 * dir} 56`}
        fill="none"
        stroke={shadeHex(skin, -0.35)}
        strokeWidth={1}
        strokeLinecap="round"
      />
    </g>
  );
}

function Eye({ cx, iris, outline }: { cx: number; iris: string; outline: string }) {
  return (
    <g>
      <ellipse cx={cx} cy={50.6} rx={4.4} ry={2.7} fill="#f7f3ea" />
      <circle cx={cx + 0.3} cy={50.7} r={2.15} fill={iris} />
      <circle cx={cx + 0.3} cy={50.7} r={1} fill="#0b0806" />
      <circle cx={cx + 1} cy={50} r={0.55} fill="#fff" />
      <path
        d={`M${cx - 4.8} 50.4 C${cx - 3} 47.4 ${cx + 3} 47.4 ${cx + 4.8} 50.4`}
        fill="none"
        stroke={outline}
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <path
        d={`M${cx - 3.4} 52.9 C${cx - 1.4} 53.8 ${cx + 1.4} 53.8 ${cx + 3.4} 52.9`}
        fill="none"
        stroke={outline}
        strokeWidth={0.6}
        strokeLinecap="round"
        opacity={0.5}
      />
    </g>
  );
}

function Accessory({ id, part }: { id: string; part: FacePartOption }) {
  if (id === "arete") {
    return (
      <circle
        data-face-layer="accessory"
        cx={25.6}
        cy={59.6}
        r={1.5}
        fill="none"
        stroke={GOLD}
        strokeWidth={0.9}
      />
    );
  }
  if (id === "cinta") {
    return (
      <g data-face-layer="accessory">
        <path d={part.paths![0]!} fill="#c8102e" stroke="#7a0a1c" strokeWidth={0.8} />
        <path
          d="M27 35.6 C36 31.4 64 31.4 73 35.6"
          fill="none"
          stroke="#fff"
          strokeWidth={0.7}
          opacity={0.8}
        />
      </g>
    );
  }
  if (id === "curita") {
    return (
      <g data-face-layer="accessory">
        <path d={part.paths![0]!} fill="#e9c79c" stroke="#a7825a" strokeWidth={0.6} />
        <path d="M48.8 54.8 L51.6 54.2 L52.2 56.8 L49.4 57.4 Z" fill="#d7b386" />
      </g>
    );
  }
  if (id === "vendaje") {
    return (
      <g data-face-layer="accessory">
        <path d={part.paths![0]!} fill="#f4f1ea" stroke="#bdb6a8" strokeWidth={0.6} />
        <path d="M59.6 40.6 L60.3 43.7 M63.2 40 L63.9 43.1" stroke="#bdb6a8" strokeWidth={0.5} />
      </g>
    );
  }
  return null;
}
