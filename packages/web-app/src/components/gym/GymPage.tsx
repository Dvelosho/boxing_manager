import { Link, useSearchParams } from "react-router-dom";
import {
  boxerPopularityCap,
  boxerSlots,
  fightSalary,
  gymConfig,
  levelSlots,
  maxGymLevel,
  projectWeek,
} from "@boxing-manager/sim-core/gym";
import { formatMoney, formatPopularity } from "../../data/economyLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { FacilitiesSection } from "./FacilitiesSection";
import { TrainersSection } from "./TrainersSection";
import { WeeklyReportCard } from "./WeeklyReportCard";

const TABS = [
  { id: "resumen", label: "Resumen" },
  { id: "entrenadores", label: "Entrenadores" },
  { id: "instalaciones", label: "Instalaciones" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function Card({
  title,
  children,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <section
      className="rounded-md border border-white/10 bg-white/5 p-3"
      data-testid={testId}
    >
      <h2 className="font-display text-lg">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function GymPage() {
  const gym = useManagerStore((s) => s.gym);
  const gymState = useManagerStore((s) => s.gymState);
  const roster = useManagerStore((s) => s.roster());
  const [params, setParams] = useSearchParams();
  const tab: TabId =
    TABS.find((t) => t.id === params.get("tab"))?.id ?? "resumen";

  const slots = boxerSlots(gymState);
  const week = projectWeek(gymState);
  const [latest, ...older] = gymState.reports;

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="gym-page">
      <header>
        <h1 className="font-display text-2xl">Gym y manager</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {gym ? `${gym.name} · ${gym.city}` : "Tu gimnasio"} · cierre semanal
          cada {gymConfig.week.days} días de juego
        </p>
      </header>

      <div
        className="rounded-md border border-white/10 bg-gradient-to-br from-white/10 to-transparent p-4"
        data-testid="gym-cash"
      >
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Caja del manager
        </p>
        <p
          className={`font-display text-4xl leading-tight ${gymState.cash < 0 ? "text-red-300" : ""}`}
          data-testid="cash"
        >
          {formatMoney(gymState.cash)}
        </p>
        <p
          className="mt-1 text-xs text-[var(--color-muted)]"
          data-testid="next-close"
        >
          Próximo cierre {formatGameDate(week.closesOn)}: mantención{" "}
          {formatMoney(week.upkeep + week.facilityUpkeep)}
          {week.trainerWages > 0
            ? ` + entrenadores ${formatMoney(week.trainerWages)}`
            : ""}
          {week.wages > 0 ? ` + sueldos ${formatMoney(week.wages)}` : ""} →
          quedarías con{" "}
          <span className={week.cashAfter < 0 ? "text-red-300" : "text-white"}>
            {formatMoney(week.cashAfter)}
          </span>
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Secciones del gym"
        className="grid grid-cols-3 gap-1 rounded-md bg-white/5 p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            data-testid={`gym-tab-${t.id}`}
            className={`touch-target rounded px-1 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-brand text-white"
                : "text-white/70 hover:bg-white/10"
            }`}
            onClick={() =>
              setParams(t.id === "resumen" ? {} : { tab: t.id }, {
                replace: true,
              })
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "entrenadores" && <TrainersSection />}
      {tab === "instalaciones" && <FacilitiesSection />}

      {tab === "resumen" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-md border border-white/10 p-3"
              data-testid="gym-level"
            >
              <p className="text-xs text-[var(--color-muted)]">Nivel del gym</p>
              <p className="font-display text-2xl">
                {gymState.level}
                <span className="text-sm text-[var(--color-muted)]">
                  {" "}
                  / {maxGymLevel()}
                </span>
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                Tope de fama {boxerPopularityCap(gymState.level)}
              </p>
            </div>
            <div
              className="rounded-md border border-white/10 p-3"
              data-testid="gym-slots"
            >
              <p className="text-xs text-[var(--color-muted)]">
                Cupos de boxeador
              </p>
              <p className="font-display text-2xl">
                {roster.length}
                <span className="text-sm text-[var(--color-muted)]">
                  {" "}
                  / {slots}
                </span>
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                {levelSlots(gymState.level)} por nivel
                {gymState.extraSlots > 0
                  ? ` + ${gymState.extraSlots} comprados`
                  : ""}
              </p>
            </div>
          </div>

          <div
            className="rounded-md border border-white/10 p-3"
            data-testid="gym-popularity"
          >
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-semibold">Popularidad del gym</p>
              <p className="font-display text-xl">
                {formatPopularity(gymState.popularity)}
                <span className="text-sm text-[var(--color-muted)]">
                  {" "}
                  / 100
                </span>
              </p>
            </div>
            <div
              className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"
              aria-hidden
            >
              <div
                className="h-full rounded-full bg-brand"
                style={{
                  width: `${Math.min(100, Math.max(0, gymState.popularity))}%`,
                }}
              />
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Sube con los triunfos de tus boxeadores, baja sin peleas y
              desbloquea marcas mejores.
            </p>
          </div>

          {roster.length > 0 && (
            <Card title="Sueldos por pelea" testId="gym-salaries">
              <ul className="flex flex-col divide-y divide-white/10">
                {roster.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-2 py-1.5 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {b.name}
                      <span className="text-xs text-[var(--color-muted)]">
                        {" "}
                        · pop. {formatPopularity(b.popularity)}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(fightSalary(b.popularity))}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Se cobra en el cierre semanal por cada pelea; sube con la
                popularidad.
              </p>
            </Card>
          )}

          <div className="flex flex-col gap-2" data-testid="gym-reports">
            <h2 className="font-display text-lg">Informe semanal</h2>
            {latest ? (
              <>
                <WeeklyReportCard report={latest} />
                {older.length > 0 && (
                  <details className="text-sm">
                    <summary className="min-h-touch cursor-pointer py-2 text-brand-light">
                      Semanas anteriores ({older.length})
                    </summary>
                    <div className="flex flex-col gap-2">
                      {older.map((r) => (
                        <WeeklyReportCard
                          key={r.weekEnd}
                          report={r}
                          detailed={false}
                        />
                      ))}
                    </div>
                  </details>
                )}
              </>
            ) : (
              <p
                className="text-sm text-[var(--color-muted)]"
                data-testid="no-reports"
              >
                Aún no cierra ninguna semana. El primer informe llega el{" "}
                {formatGameDate(week.closesOn)}.
              </p>
            )}
          </div>

          <Link
            to="/boxeadores"
            className="block rounded-md border border-white/10 bg-white/5 p-3"
            data-testid="gym-boxers"
          >
            <p className="font-display text-lg">Boxeadores</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Plantilla {roster.length}/{slots} · ficha, rivales y creación
            </p>
            <p className="mt-1 text-sm font-semibold text-brand-light">Ver plantilla →</p>
          </Link>

          <Link
            to="/tienda"
            className="block rounded-md border border-white/10 bg-white/5 p-3"
            data-testid="gym-shop-link"
          >
            <p className="font-display text-lg">Tienda</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Cupos extra y mejoras de nivel del gym
            </p>
            <p className="mt-1 text-sm font-semibold text-brand-light">Ir a la tienda →</p>
          </Link>

          <Link
            to="/patrocinadores"
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="gym-sponsors"
          >
            Patrocinadores
          </Link>
        </>
      )}
    </section>
  );
}
