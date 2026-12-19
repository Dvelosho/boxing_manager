import { useEffect, useRef } from "react";
import { Button } from "../common/Button";

const AUTO_CLOSE_MS = 4500;

type Props = {
  open: boolean;
  title: string;
  body: string;
  posterSrc?: string;
  onContinue: () => void;
};

/**
 * Day-change pause: darkened screen, tap to continue or auto-close.
 */
export function DayChangePopup({
  open,
  title,
  body,
  onContinue,
}: Props) {
  const continueRef = useRef(onContinue);
  continueRef.current = onContinue;
  const closedRef = useRef(false);

  const dismiss = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    continueRef.current();
  };

  useEffect(() => {
    if (!open) {
      closedRef.current = false;
      return;
    }
    closedRef.current = false;
    const t = window.setTimeout(() => dismiss(), AUTO_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-change-title"
      data-testid="tutorial-day-change"
      onClick={dismiss}
    >
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-white/10 bg-[var(--color-surface)] p-4">
        <h2 id="day-change-title" className="font-display text-xl">
          {title}
        </h2>
        <p className="text-sm text-white/80" data-testid="tutorial-day-change-body">
          {body}
        </p>
        <Button
          className="w-full"
          onClick={dismiss}
          data-testid="tutorial-day-change-continue"
        >
          Toca para continuar
        </Button>
      </div>
    </div>
  );
}
