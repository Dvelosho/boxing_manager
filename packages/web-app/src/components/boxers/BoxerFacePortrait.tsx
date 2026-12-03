import { faceById } from "../../data/boxerFaces";

/** Simple 2D cartoon face from the fixed create pool. */
export function BoxerFacePortrait({
  faceId,
  className = "",
  testId = "boxer-face-portrait",
}: {
  faceId: string | null | undefined;
  className?: string;
  testId?: string;
}) {
  const face = faceById(faceId);
  return (
    <div
      className={`mx-auto flex aspect-square w-[140px] items-center justify-center overflow-hidden rounded-full border border-white/20 bg-gradient-to-b from-white/10 to-black/40 ${className}`}
      data-testid={testId}
      data-face-id={face.id}
      aria-label={`Cara ${face.label}`}
      role="img"
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <circle cx="50" cy="54" r="30" fill={face.skin} />
        <path d={face.hairPath} fill={face.hair} />
        <circle cx="40" cy="52" r="3.2" fill={face.eyes} />
        <circle cx="60" cy="52" r="3.2" fill={face.eyes} />
        <path
          d="M42 66 Q50 72 58 66"
          fill="none"
          stroke="#5a3a28"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
