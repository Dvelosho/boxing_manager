import { useEffect, useState } from "react";
import { Button } from "../common/Button";

type Props = {
  open: boolean;
  title: string;
  body: string;
  onContinue: () => void;
};

/**
 * Short sun-set → sun-rise animation, then copy that today is fight day.
 */
export function DayChangePopup({ open, title, body, onContinue }: Props) {
  const [phase, setPhase] = useState<"set" | "rise" | "text">("set");

  useEffect(() => {
    if (!open) {
      setPhase("set");
      return;
    }
    setPhase("set");
    const t1 = window.setTimeout(() => setPhase("rise"), 700);
    const t2 = window.setTimeout(() => setPhase("text"), 1400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-change-title"
      data-testid="tutorial-day-change"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-white/15 bg-[var(--color-surface,#1a1a1a)] shadow-xl">
        <div
          className="relative flex h-36 items-end justify-center overflow-hidden bg-gradient-to-b from-[#1a2744] via-[#3d2a4a] to-[#1a120c]"
          data-testid="tutorial-day-change-sky"
          data-phase={phase}
        >
          <div
            className={`absolute h-14 w-14 rounded-full bg-[#f5c16c] shadow-[0_0_24px_rgba(245,193,108,0.55)] transition-all duration-700 ease-in-out ${
              phase === "set"
                ? "translate-y-10 opacity-90"
                : phase === "rise"
                  ? "-translate-y-6 opacity-100"
                  : "-translate-y-8 opacity-100"
            }`}
            aria-hidden
            data-testid="tutorial-day-change-sun"
          />
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/50 to-transparent" />
        </div>
        <div className="flex flex-col gap-3 p-4">
          <h2 id="day-change-title" className="font-display text-xl">
            {title}
          </h2>
          <p
            className={`text-sm text-[var(--color-muted)] transition-opacity duration-300 ${
              phase === "text" ? "opacity-100" : "opacity-40"
            }`}
            data-testid="tutorial-day-change-body"
          >
            {body}
          </p>
          <Button
            className="mt-1 w-full"
            onClick={onContinue}
            data-testid="tutorial-day-change-continue"
          >
            Ir a la preparación
          </Button>
        </div>
      </div>
    </div>
  );
}
