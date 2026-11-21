import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { StatRow } from "../boxerTypes";

type Props = {
  stats: StatRow[];
};

export function SimulationRadar({ stats }: Props) {
  const data = stats.map((s) => ({
    attr: s.label,
    value: s.value,
    fullMark: s.max,
  }));

  return (
    <section className="bp-section bp-sim" aria-label="Atributos de simulación">
      <header className="bp-section__head">
        <h2>Atributos de simulación</h2>
        <span className="bp-badge bp-badge--muted">Derivados</span>
      </header>
      <div className="bp-sim__layout">
        <div className="bp-radar" role="img" aria-label="Radar de atributos derivados">
          <ResponsiveContainer width="100%" height={280}>
            <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
              <PolarGrid stroke="#d5c7ba" />
              <PolarAngleAxis
                dataKey="attr"
                tick={{ fill: "#6b5e54", fontSize: 11 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={{ fill: "#a89484", fontSize: 10 }}
              />
              <Radar
                name="Simulación"
                dataKey="value"
                stroke="#b42318"
                fill="#b42318"
                fillOpacity={0.28}
              />
              <Tooltip
                formatter={(value) => [`${value}`, "Valor"]}
                contentStyle={{
                  background: "#1c1714",
                  border: "none",
                  borderRadius: 10,
                  color: "#f7efe7",
                  fontSize: 12,
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <ul className="bp-bars bp-bars--compact">
          {stats.map((stat) => {
            const pct = Math.max(0, Math.min(100, (stat.value / stat.max) * 100));
            const tip = stat.formula || undefined;
            return (
              <li
                key={stat.key}
                className="bp-bar"
                title={tip}
                data-formula={tip}
              >
                <div className="bp-bar__meta">
                  <span className="bp-bar__label">
                    {stat.label}
                    {tip ? (
                      <abbr className="bp-formula-hint" title={tip}>
                        ⓘ
                      </abbr>
                    ) : null}
                  </span>
                  <span className="bp-bar__value">{stat.value}</span>
                </div>
                <div className="bp-bar__track" aria-hidden="true">
                  <div
                    className="bp-bar__fill bp-bar__fill--sim"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
