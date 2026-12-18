import { Link } from "react-router-dom";
import type { TrainingRunReport } from "@boxing-manager/sim-core/training";
import type { WeeklyReport } from "@boxing-manager/sim-core/gym";
import {
  aptitudeLabel,
  formatGameDate,
  STAT_LABELS,
  targetLabel,
} from "../../data/trainingLabels";
import type { BoxerFood } from "../../data/boxerNutrition";
import { formatKg } from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import { signedKg, stopText } from "../../data/nutritionLabels";
import { Button } from "../common/Button";
import { WeeklyReportCard } from "../gym/WeeklyReportCard";

type Props = {
  report: TrainingRunReport;
  toDate: string;
  boxerName: string;
  /** Weekly closes that happened during these days. */
  weeklyReports: WeeklyReport[];
  departed: string[];
  food: BoxerFood[];
  fightEventId: string | null;
  fightHref?: string | null;
  /** Extra plan days waiting for Dev / pass day. */
  scheduledDays?: number;
  /** Offered when the next day can still take training. */
  onNextDay?: () => void;
  onAgain: () => void;
};

function fmt(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

function ChangeRow({
  label,
  from,
  to,
}: {
  label: string;
  from: number;
  to: number;
}) {
  const delta = to - from;
  return (
    <li className="flex items-baseline justify-between gap-2 text-sm">
      <span>{label}</span>
      <span className="tabular-nums text-[var(--color-muted)]">
        {fmt(from)} → <span className="text-white">{fmt(to)}</span>{" "}
        <span className={delta >= 0 ? "text-green-400" : "text-brand-light"}>
          ({delta >= 0 ? "+" : ""}
          {fmt(delta)})
        </span>
      </span>
    </li>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-white/10 bg-white/5 p-3">
      <h2 className="font-display text-base">{title}</h2>
      <ul className="mt-2 flex flex-col gap-1.5">{children}</ul>
    </div>
  );
}

export function TrainingSummary({
  report,
  toDate,
  boxerName,
  weeklyReports,
  departed,
  food,
  fightEventId,
  fightHref,
  scheduledDays = 0,
  onNextDay,
  onAgain,
}: Props) {
  const skills = Object.entries(report.skills);
  const stats = Object.entries(report.stats);
  const aptitudes = Object.entries(report.aptitudes);
  const nothing =
    skills.length === 0 &&
    stats.length === 0 &&
    aptitudes.length === 0 &&
    !report.combosSkill &&
    report.learned.length === 0;

  return (
    <section
      className="flex flex-col gap-4 pb-8"
      data-testid="training-summary"
    >
      <header>
        <h1 className="font-display text-2xl">Resumen</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {boxerName} · {report.days.length}{" "}
          {report.days.length === 1 ? "día aplicado" : "días aplicados"} ·{" "}
          {report.sessionsDone} sesiones. Fecha del juego:{" "}
          {formatGameDate(toDate)}.
        </p>
        {scheduledDays > 0 && (
          <p
            className="mt-1 text-sm text-amber-200"
            data-testid="training-scheduled"
          >
            Quedan {scheduledDays}{" "}
            {scheduledDays === 1 ? "día programado" : "días programados"} en el
            calendario: se aplican cuando llegue cada día. El reloj no avanzó.
          </p>
        )}
        {report.cost > 0 && (
          <p
            className="mt-1 text-sm text-[var(--color-muted)]"
            data-testid="training-spent"
          >
            Gastado en entrenamiento (caja del manager): {formatMoney(report.cost)}
          </p>
        )}
        {report.costBreakdown.discount && (
          <p className="mt-1 text-sm text-green-300" data-testid="training-sponsor">
            {report.costBreakdown.discount.label} pagó{" "}
            {formatMoney(report.costBreakdown.discount.amount)} de las sesiones (
            {Math.round(report.costBreakdown.discount.pct * 100)}%).
          </p>
        )}
      </header>

      {departed.length > 0 && (
        <p
          className="rounded-md border border-red-400/60 bg-red-500/15 p-3 text-sm font-semibold"
          role="alert"
          data-testid="training-departed"
        >
          {departed.join(", ")} {departed.length === 1 ? "dejó" : "dejaron"} el gym.
        </p>
      )}

      {food.length > 0 && (
        <div
          className="rounded-md border border-white/10 bg-white/5 p-3"
          data-testid="training-food"
        >
          <h2 className="font-display text-base">Comida del gym</h2>
          <ul className="mt-2 flex flex-col gap-1.5">
            {food.map((f) => (
              <li key={f.boxerId} className="text-sm">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">{f.boxerName}</span>
                  <span className="shrink-0 tabular-nums text-[var(--color-muted)]">
                    {formatKg(f.fromKg)} → <span className="text-white">{formatKg(f.toKg)}</span>{" "}
                    ({signedKg(f.toKg - f.fromKg)})
                  </span>
                </span>
                {f.stopped && (
                  <span className="block text-xs text-amber-200">
                    {stopText(f.stopped.reason, f.boxerName)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--color-muted)]" data-testid="training-food-cost">
            Comida pagada con la caja: {formatMoney(food.reduce((n, f) => n + f.cost, 0))}
            {food.some((f) => f.sponsor)
              ? ` (${[...new Set(food.flatMap((f) => (f.sponsor ? [f.sponsor] : [])))].join(", ")} descuenta ${formatMoney(food.reduce((n, f) => n + f.discount, 0))})`
              : ""}
            .
          </p>
          <Link
            to="/entrenamiento?tab=nutricion"
            className="mt-1 inline-block text-sm text-brand-light underline"
          >
            Ver nutrición
          </Link>
        </div>
      )}

      {weeklyReports.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="training-weekly">
          <h2 className="font-display text-base">
            {weeklyReports.length === 1
              ? "Cierre semanal"
              : `${weeklyReports.length} cierres semanales`}
          </h2>
          {weeklyReports.map((r) => (
            <WeeklyReportCard key={r.weekEnd} report={r} detailed={false} />
          ))}
          <Link to="/finanzas" className="text-sm text-brand-light underline">
            Ver finanzas
          </Link>
        </div>
      )}

      {report.bonus.sessions > 0 && (
        <div
          className="rounded-md border border-green-400/40 bg-green-500/10 p-3"
          data-testid="training-bonus"
        >
          <h2 className="font-display text-base">Bonos aplicados</h2>
          <p className="mt-1 text-sm">
            {report.bonus.sessions}{" "}
            {report.bonus.sessions === 1 ? "sesión con bono" : "sesiones con bono"}
            {report.bonus.extraPoints > 0
              ? `: +${report.bonus.extraPoints.toFixed(2)} puntos de skill y stats extra`
              : ""}
            {report.bonus.extraLearn > 0
              ? `${report.bonus.extraPoints > 0 ? " y" : ":"} +${report.bonus.extraLearn.toFixed(2)} sesiones de aprendizaje`
              : ""}
            .
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {report.bonus.sources.join(" · ")}
          </p>
        </div>
      )}

      {report.learned.length > 0 && (
        <Section title="Aprendió">
          {report.learned.map((t) => (
            <li
              key={`${t.kind}:${t.id}`}
              className="text-sm font-semibold text-green-400"
              data-testid="learned-item"
            >
              {targetLabel(t)}
            </li>
          ))}
        </Section>
      )}

      {report.birthdays.length > 0 && (
        <Section title="Cumpleaños">
          <li className="text-sm">
            {report.ageBefore} → {report.ageAfter} años (
            {report.birthdays.length === 1
              ? "1 cumpleaños"
              : `${report.birthdays.length} cumpleaños`}
            ). La edad también mueve los stats.
          </li>
        </Section>
      )}

      {skills.length > 0 && (
        <Section title="Golpes">
          {skills.map(([id, c]) => (
            <ChangeRow
              key={id}
              label={targetLabel({ kind: "move", id })}
              from={c.from}
              to={c.to}
            />
          ))}
        </Section>
      )}

      {report.combosSkill && (
        <Section title="Combos">
          <ChangeRow
            label="Skill de combos"
            from={report.combosSkill.from}
            to={report.combosSkill.to}
          />
        </Section>
      )}

      {stats.length > 0 && (
        <Section title="Stats">
          {stats.map(([key, c]) => (
            <ChangeRow
              key={key}
              label={STAT_LABELS[key] ?? key}
              from={c.from}
              to={c.to}
            />
          ))}
        </Section>
      )}

      {aptitudes.length > 0 && (
        <Section title="Postura, guardia y defensa">
          {aptitudes.map(([key, c]) => (
            <ChangeRow
              key={key}
              label={aptitudeLabel(key)}
              from={c.from}
              to={c.to}
            />
          ))}
        </Section>
      )}

      {report.inProgress.length > 0 && (
        <Section title="Aprendizaje en curso">
          {report.inProgress.map((p) => {
            const [kind, id] = p.key.split(":") as [string, string];
            return (
              <li
                key={p.key}
                className="flex items-baseline justify-between text-sm"
              >
                <span>{targetLabel({ kind, id })}</span>
                <span className="tabular-nums text-[var(--color-muted)]">
                  {fmt(p.value)}/{p.required} sesiones
                </span>
              </li>
            );
          })}
        </Section>
      )}

      {nothing && (
        <p className="text-sm text-[var(--color-muted)]">
          Solo descansaste: sin cambios en skills ni stats.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {fightEventId && (
          <Link
            to={fightHref ?? `/evento/${fightEventId}`}
            className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            Ir a la preparación de la pelea
          </Link>
        )}
        {onNextDay && (
          <Button onClick={onNextDay} data-testid="train-add-next-day">
            Agregar entrenamiento para el día siguiente
          </Button>
        )}
        <Button variant="secondary" onClick={onAgain}>
          Volver al calendario
        </Button>
        <Link
          to="/"
          className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
        >
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
