import { useEffect, type ReactNode } from "react";
import { Button } from "./Button";

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

export function Modal({ open, title, onClose, children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl bg-[var(--color-surface)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <h2 id="modal-title" className="font-display text-lg">
            {title}
          </h2>
          <Button
            variant="ghost"
            aria-label="Cerrar"
            className="!min-h-touch !min-w-touch px-2"
            onClick={onClose}
          >
            Cerrar
          </Button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
