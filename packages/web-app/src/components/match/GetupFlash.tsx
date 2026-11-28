import { GETUP_FLASH_MS } from "../../config/fightTiming";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

type Props = {
  /** Changes with every get-up so the flash restarts. */
  flashKey: number | null;
  speed: number;
};

/** Brief flash over the ring when a boxer stands. Not shown with reduced motion. */
export function GetupFlash({ flashKey, speed }: Props) {
  const reduced = usePrefersReducedMotion();
  if (flashKey === null || reduced) return null;
  return (
    <div
      key={flashKey}
      className="getup-flash pointer-events-none absolute inset-0 z-10 rounded-sm"
      data-testid="getup-flash"
      style={{ animationDuration: `${Math.round(GETUP_FLASH_MS / speed)}ms` }}
      aria-hidden="true"
    />
  );
}
