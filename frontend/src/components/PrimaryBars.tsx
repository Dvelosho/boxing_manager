import type { StatRow } from "../boxerTypes";

const ICON_CLASS: Record<string, string> = {
  fuerza: "icon-fuerza",
  agilidad: "icon-agilidad",
  vitalidad: "icon-vitalidad",
};

type Props = {
  stats: StatRow[];
  sectionLabel: string;
};

export function PrimaryBars({ stats, sectionLabel }: Props) {
  return (
    <section className="bp-section bp-primary" aria-label="Atributos base">
      <header className="bp-section__head">
        <h2>Atributos primarios</h2>
        <span className="bp-badge">{sectionLabel}</span>
      </header>
      <ul className="bp-bars">
        {stats.map((stat) => {
          const pct = Math.max(0, Math.min(100, (stat.value / stat.max) * 100));
          return (
            <li key={stat.key} className="bp-bar">
              <div className="bp-bar__meta">
                <span
                  className={`bp-bar__icon ${ICON_CLASS[stat.key] ?? ""}`}
                  aria-hidden="true"
                />
                <span className="bp-bar__label">{stat.label}</span>
                <span className="bp-bar__value">{stat.value}</span>
              </div>
              <div
                className="bp-bar__track"
                role="meter"
                aria-valuenow={stat.value}
                aria-valuemin={0}
                aria-valuemax={stat.max}
                aria-label={stat.label}
              >
                <div
                  className="bp-bar__fill bp-bar__fill--base"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
