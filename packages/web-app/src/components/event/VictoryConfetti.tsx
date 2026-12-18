import { useEffect, useMemo, useState } from "react";

const COLORS = ["#d32f2f", "#e0b23a", "#6cb4ff", "#2e7d32", "#ff6659", "#f5f5f7"];
const PIECE_COUNT = 56;
const DURATION_MS = 3800;

type Piece = {
  id: number;
  left: number;
  delay: number;
  duration: number;
  color: string;
  rotate: number;
  width: number;
  height: number;
  drift: number;
};

/**
 * Full-viewport colored-paper confetti for a player win.
 * Hidden when the user prefers reduced motion.
 *
 * Fall distance uses vh, not % of the piece: a percentage transform is
 * relative to the 6–12px paper, so pieces used to stay near the top.
 */
export function VictoryConfetti({
  active,
  testId = "victory-confetti",
}: {
  active: boolean;
  testId?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!active || reduced) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), DURATION_MS);
    return () => window.clearTimeout(t);
  }, [active, reduced]);

  const pieces = useMemo<Piece[]>(() => {
    // Deterministic layout so SSR/tests stay stable.
    return Array.from({ length: PIECE_COUNT }, (_, i) => ({
      id: i,
      left: ((i * 37) % 100) + (i % 3) * 0.4,
      delay: (i % 10) * 0.07,
      duration: 2.4 + (i % 6) * 0.16,
      color: COLORS[i % COLORS.length]!,
      rotate: (i * 47) % 360,
      width: 6 + (i % 4),
      height: 9 + (i % 5),
      drift: ((i % 7) - 3) * 10,
    }));
  }, []);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      data-testid={testId}
      aria-hidden
    >
      <style>{`
        @keyframes victory-confetti-fall {
          0% { transform: translate3d(0, -8vh, 0) rotate(0deg); opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate3d(var(--confetti-drift, 12px), 112vh, 0) rotate(540deg); opacity: 0; }
        }
      `}</style>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 block rounded-[1px]"
          style={{
            left: `${p.left}%`,
            width: p.width,
            height: p.height,
            backgroundColor: p.color,
            transform: `rotate(${p.rotate}deg)`,
            ["--confetti-drift" as string]: `${p.drift}px`,
            animation: `victory-confetti-fall ${p.duration}s linear ${p.delay}s both`,
          }}
        />
      ))}
    </div>
  );
}
