import { Link } from "react-router-dom";
import type { TrainingGapBoxer } from "../../data/calendarEvents";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";

type Props = {
  gaps: readonly TrainingGapBoxer[];
  /** When set, badges call this instead of navigating via href. */
  onSelect?: (gap: TrainingGapBoxer) => void;
  testIdPrefix?: string;
};

/** Compact per-boxer "falta entrenamiento" badges for calendar days. */
export function TrainingGapBadges({
  gaps,
  onSelect,
  testIdPrefix = "train-gap",
}: Props) {
  if (gaps.length === 0) return null;

  return (
    <ul
      className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5"
      data-testid={`${testIdPrefix}-list`}
      aria-label="Falta entrenamiento"
    >
      {gaps.map((gap) => {
        const label = `${gap.name}: falta entrenamiento`;
        const className =
          "inline-flex shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-300";
        const face = (
          <BoxerFacePortrait
            face={gap.face}
            faceId={gap.faceId}
            boxerId={gap.boxerId}
            size="xs"
            className="!mx-0 border-amber-400/50"
            testId={`${testIdPrefix}-face-${gap.boxerId}`}
          />
        );

        if (onSelect) {
          return (
            <li key={gap.boxerId}>
              <button
                type="button"
                title={label}
                aria-label={label}
                data-testid={`${testIdPrefix}-${gap.boxerId}`}
                data-boxer-id={gap.boxerId}
                className={className}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(gap);
                }}
              >
                {face}
              </button>
            </li>
          );
        }

        if (gap.href) {
          return (
            <li key={gap.boxerId}>
              <Link
                to={gap.href}
                title={label}
                aria-label={label}
                data-testid={`${testIdPrefix}-${gap.boxerId}`}
                data-boxer-id={gap.boxerId}
                className={className}
                onClick={(e) => e.stopPropagation()}
              >
                {face}
              </Link>
            </li>
          );
        }

        return (
          <li key={gap.boxerId}>
            <span
              title={label}
              aria-label={label}
              data-testid={`${testIdPrefix}-${gap.boxerId}`}
              data-boxer-id={gap.boxerId}
              className={`${className} opacity-70`}
            >
              {face}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
