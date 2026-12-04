const SIZE = { w: 320, h: 270 };
const CENTER = { x: SIZE.w / 2, y: SIZE.h / 2 };
const RADIUS = 88;
const RINGS = [0.25, 0.5, 0.75, 1];

/** Axis row for StatRadar (profile secondaries or create primaries). */
export type RadarAxis = {
  key: string;
  label: string;
  value: number;
};

function point(i: number, count: number, ratio: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
  return {
    x: CENTER.x + Math.cos(angle) * RADIUS * ratio,
    y: CENTER.y + Math.sin(angle) * RADIUS * ratio,
  };
}

function polygon(count: number, ratioOf: (i: number) => number): string {
  return Array.from({ length: count }, (_, i) => {
    const p = point(i, count, ratioOf(i));
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(" ");
}

function anchor(x: number): "start" | "middle" | "end" {
  if (Math.abs(x - CENTER.x) < 4) return "middle";
  return x > CENTER.x ? "start" : "end";
}

/** Polygon radar (hex for 6 secondaries, triangle for 3 primaries), plain SVG. */
export function StatRadar({
  stats,
  max,
  testId = "stat-radar",
}: {
  stats: readonly RadarAxis[];
  max: number;
  testId?: string;
}) {
  const n = stats.length;
  const ratio = (i: number) => Math.min(1, Math.max(0, stats[i]!.value / max));
  return (
    <svg
      viewBox={`0 0 ${SIZE.w} ${SIZE.h}`}
      className="mx-auto block w-full max-w-[340px]"
      role="img"
      aria-label={`Radar de stats: ${stats.map((s) => `${s.label} ${Math.round(s.value)}`).join(", ")}`}
      data-testid={testId}
    >
      {RINGS.map((r) => (
        <polygon
          key={r}
          points={polygon(n, () => r)}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1}
        />
      ))}
      {stats.map((s, i) => {
        const end = point(i, n, 1);
        return (
          <line
            key={s.key}
            x1={CENTER.x}
            y1={CENTER.y}
            x2={end.x}
            y2={end.y}
            stroke="rgba(255,255,255,0.14)"
            strokeWidth={1}
          />
        );
      })}
      <polygon
        points={polygon(n, ratio)}
        fill="rgba(211,47,47,0.35)"
        stroke="#ff6659"
        strokeWidth={2}
        strokeLinejoin="round"
        data-testid="stat-radar-shape"
      />
      {stats.map((s, i) => {
        const p = point(i, n, ratio(i));
        return <circle key={s.key} cx={p.x} cy={p.y} r={3} fill="#ff6659" />;
      })}
      {stats.map((s, i) => {
        const p = point(i, n, 1.2);
        const dy = p.y < CENTER.y - 10 ? -6 : p.y > CENTER.y + 10 ? 10 : 0;
        return (
          <text
            key={s.key}
            x={p.x}
            y={p.y + dy}
            textAnchor={anchor(p.x)}
            className="fill-current text-[11px]"
          >
            <tspan className="font-semibold">{s.label}</tspan>
            <tspan x={p.x} dy={13} className="fill-[#ff6659] font-display text-[12px]">
              {Math.round(s.value)}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
