import { useState } from "react";
import { gymConfig, maxGymLevel } from "@boxing-manager/sim-core/gym";
import {
  hireBlock,
  replaceableTrainer,
  trainerEntries,
  type TrainerEntry,
} from "@boxing-manager/sim-core/gymStaff";
import {
  getTrainer,
  specialtyLabel,
  trainerSlots,
  trainersConfig,
} from "@boxing-manager/sim-core/staff";
import { formatMoney, formatPopularity } from "../../data/economyLabels";
import { shopBlockText } from "../../data/gymLabels";
import { rulesText } from "../../data/staffLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

type Message = { ok: boolean; text: string };

function TrainerCard({
  entry,
  children,
}: {
  entry: TrainerEntry;
  children?: React.ReactNode;
}) {
  const { def, status } = entry;
  return (
    <li
      className={`rounded-md border p-3 ${
        status === "hired"
          ? "border-brand/60 bg-brand/10"
          : status === "locked"
            ? "border-white/10 bg-black/20 opacity-70"
            : "border-white/10 bg-white/5"
      }`}
      data-testid={`trainer-${def.id}`}
      data-status={status}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{def.name}</p>
          <p className="text-xs text-[var(--color-muted)]">{def.title}</p>
        </div>
        <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
          {formatMoney(def.weeklyWage)}
          <span className="block text-[10px] font-normal text-[var(--color-muted)]">
            por semana
          </span>
        </p>
      </div>
      <p className="mt-1 text-xs text-green-300">{rulesText(def.rules)}</p>
      {children}
    </li>
  );
}

export function TrainersSection() {
  const gymState = useManagerStore((s) => s.gymState);
  const hireTrainer = useManagerStore((s) => s.hireTrainer);
  const fireTrainer = useManagerStore((s) => s.fireTrainer);
  const replaceTrainer = useManagerStore((s) => s.replaceTrainer);
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmFire, setConfirmFire] = useState<string | null>(null);
  const sponsorStaff = useManagerStore((s) => s.sponsorStaffToday());

  const entries = trainerEntries(gymState);
  const hired = entries.filter((e) => e.status === "hired");
  const slots = trainerSlots(gymState.level);
  const hiredGeneral = hired.filter((e) => e.def.kind === "general").length;
  const hiredSpecific = hired.length - hiredGeneral;
  const weekly = hired.reduce((s, e) => s + e.def.weeklyWage, 0);

  function report(res: { ok: true } | { ok: false; reason: string }, ok: string) {
    setMessage(res.ok ? { ok: true, text: ok } : { ok: false, text: res.reason });
  }

  const groups: { key: string; title: string; entries: TrainerEntry[] }[] = [
    {
      key: "general",
      title: "Entrenador general",
      entries: entries.filter((e) => e.def.kind === "general"),
    },
    ...Object.keys(trainersConfig.specialties).map((sp) => ({
      key: sp,
      title: specialtyLabel(sp),
      entries: entries.filter((e) => e.def.specialty === sp),
    })),
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="gym-trainers">
      <div className="rounded-md border border-white/10 p-3" data-testid="trainer-slots">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">Equipo técnico</p>
          <p className="text-xs text-[var(--color-muted)]">
            Gym nivel {gymState.level} / {maxGymLevel()}
          </p>
        </div>
        <p className="mt-1 text-sm">
          General {hiredGeneral}/{slots.general} · Específicos {hiredSpecific}/
          {slots.specific}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Nivel 1: un entrenador general. Desde el nivel 2 se suma un específico por
          nivel. Popularidad del gym: {formatPopularity(gymState.popularity)}; los mejores
          entrenadores exigen más.
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid="trainer-payroll">
          Sueldos: {formatMoney(weekly)} por semana, se cobran en el cierre semanal
          (prorrateados por los días trabajados).
        </p>
      </div>

      {message && (
        <p
          className={`text-sm ${message.ok ? "text-green-400" : "text-brand-light"}`}
          role="alert"
          data-testid="trainer-message"
        >
          {message.text}
        </p>
      )}

      {sponsorStaff.length > 0 && (
        <section data-testid="sponsor-staff">
          <h2 className="font-display text-lg">Personal de patrocinadores</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {sponsorStaff.map((m) => (
              <li
                key={m.contractId}
                className="rounded-md border border-white/10 bg-white/5 p-3"
                data-testid={`sponsor-staff-${m.role}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{m.label}</p>
                  <p className="text-xs text-[var(--color-muted)]">Sin sueldo</p>
                </div>
                <p className="text-xs text-[var(--color-muted)]">
                  Prestado por {m.brandName} hasta el {formatGameDate(m.until)}.
                </p>
                {m.comingSoon && (
                  <p className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-200">
                    <span className="font-semibold uppercase">Próximamente · </span>
                    {m.comingSoon}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section data-testid="trainers-hired">
        <h2 className="font-display text-lg">Contratados</h2>
        {hired.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--color-muted)]" data-testid="no-trainers">
            Aún no tienes entrenadores. Contrata uno abajo para ganar bonos al entrenar.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {hired.map((e) => (
              <TrainerCard key={e.def.id} entry={e}>
                {confirmFire === e.def.id ? (
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="danger"
                      className="flex-1"
                      data-testid={`fire-confirm-${e.def.id}`}
                      onClick={() => {
                        report(fireTrainer(e.def.id), `${e.def.name} dejó el equipo.`);
                        setConfirmFire(null);
                      }}
                    >
                      Sí, despedir
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setConfirmFire(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="secondary"
                    className="mt-2 w-full"
                    data-testid={`fire-${e.def.id}`}
                    onClick={() => setConfirmFire(e.def.id)}
                  >
                    Despedir
                  </Button>
                )}
              </TrainerCard>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4" data-testid="trainers-market">
        <h2 className="font-display text-lg">Disponibles</h2>
        {groups.map((g) => {
          const candidates = g.entries.filter((e) => e.status !== "hired");
          if (candidates.length === 0) return null;
          return (
            <div key={g.key} data-testid={`trainer-group-${g.key}`}>
              <h3 className="text-sm font-semibold text-[var(--color-muted)]">{g.title}</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {candidates.map((e) => {
                  const replace = replaceableTrainer(gymState, e.def.id);
                  const replaceBlock = replace
                    ? hireBlock(gymState, e.def.id, replace)
                    : e.block;
                  const canReplace = replace !== null && replaceBlock === null;
                  return (
                    <TrainerCard key={e.def.id} entry={e}>
                      {e.status === "locked" && e.block?.kind === "popularidad" && (
                        <p
                          className="mt-2 text-xs text-amber-300"
                          data-testid={`trainer-requirement-${e.def.id}`}
                        >
                          {shopBlockText(e.block)}
                        </p>
                      )}
                      {e.status === "available" && e.block === null && (
                        <Button
                          className="mt-2 w-full"
                          data-testid={`hire-${e.def.id}`}
                          onClick={() =>
                            report(hireTrainer(e.def.id), `Contrataste a ${e.def.name}.`)
                          }
                        >
                          Contratar
                        </Button>
                      )}
                      {e.status === "available" && e.block !== null && (
                        <>
                          <p
                            className="mt-2 text-xs text-brand-light"
                            data-testid={`trainer-block-${e.def.id}`}
                          >
                            {shopBlockText(e.block)}
                          </p>
                          {canReplace && (
                            <Button
                              variant="secondary"
                              className="mt-2 w-full"
                              data-testid={`replace-${e.def.id}`}
                              onClick={() =>
                                report(
                                  replaceTrainer(replace, e.def.id),
                                  `${e.def.name} reemplazó a ${getTrainer(replace)?.name ?? "otro entrenador"}.`,
                                )
                              }
                            >
                              Reemplazar a {getTrainer(replace)?.name}
                            </Button>
                          )}
                        </>
                      )}
                    </TrainerCard>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>
      <p className="text-xs text-[var(--color-muted)]">
        Un entrenador no se va si la popularidad del gym baja después de contratarlo. Los
        bonos pesan más en los skills altos (60 o más) para compensar que cuestan mucho más
        de subir. Cierre semanal cada {gymConfig.week.days} días.
      </p>
    </div>
  );
}
