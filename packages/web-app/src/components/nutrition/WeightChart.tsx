import { formatKg } from "../../data/bodyLabels";
import { formatGameDate } from "../../data/trainingLabels";

type Point = { date: string; weightKg: number };

type Props = {
  points: Point[];
  limitKg: number | null;
  goalKg: number | null;
};

const W = 320;
const H = 120;
const PAD = { l: 8, r: 8, t: 12, b: 18 };

export function WeightChart({ points, limitKg, goalKg }: Props) {
  if (points.length < 2) {
    return (
      <p className="text-xs text-[var(--color-muted)]" data-testid="weight-chart-empty">
        Peso estable: sin cambios proyectados hasta la próxima pelea.
      </p>
    );
  }
  const values = [
    ...points.map((p) => p.weightKg),
    ...(limitKg !== null ? [limitKg] : []),
    ...(goalKg !== null ? [goalKg] : []),
  ];
  const lo = Math.min(...values) - 0.5;
  const hi = Math.max(...values) + 0.5;
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * (W - PAD.l - PAD.r);
  const y = (kg: number) => PAD.t + ((hi - kg) / (hi - lo)) * (H - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.weightKg).toFixed(1)}`).join(" ");
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return (
    <figure data-testid="weight-chart" className="m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Peso proyectado de ${formatKg(first.weightKg)} a ${formatKg(last.weightKg)}`}
      >
        {limitKg !== null && (
          <g>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(limitKg)}
              y2={y(limitKg)}
              stroke="#f87171"
              strokeDasharray="4 3"
              strokeWidth="1.5"
            />
            <text x={W - PAD.r} y={y(limitKg) - 3} textAnchor="end" fontSize="10" fill="#fca5a5">
              límite {limitKg} kg
            </text>
          </g>
        )}
        {goalKg !== null && (
          <g>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(goalKg)}
              y2={y(goalKg)}
              stroke="#86efac"
              strokeDasharray="2 3"
              strokeWidth="1"
            />
            <text x={PAD.l} y={y(goalKg) - 3} fontSize="10" fill="#86efac">
              meta {formatKg(goalKg)}
            </text>
          </g>
        )}
        <path d={path} fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        <circle cx={x(0)} cy={y(first.weightKg)} r="3.5" fill="#fff" />
        <circle
          cx={x(points.length - 1)}
          cy={y(last.weightKg)}
          r="4"
          fill={limitKg !== null && last.weightKg > limitKg ? "#f87171" : "#4ade80"}
        />
        <text x={PAD.l} y={H - 4} fontSize="10" fill="#9ca3af">
          {formatGameDate(first.date)}
        </text>
        <text x={W - PAD.r} y={H - 4} textAnchor="end" fontSize="10" fill="#9ca3af">
          {formatGameDate(last.date)} · {formatKg(last.weightKg)}
        </text>
      </svg>
    </figure>
  );
}
