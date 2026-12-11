import { useState } from "react";
import { Link } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import {
  bestQualityOf,
  canFreeSearch,
  isFreeSearchDay,
  listScouts,
  openReports,
  qualityLabel,
  scoutUnlocked,
  scoutingConfig,
} from "@boxing-manager/sim-core/scouting";
import { weightClassOptions } from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import {
  daysText,
  formatFame,
  missionDaysLeft,
  missionTarget,
  prospectTalentText,
  scoutLabel,
  scoutSummary,
} from "../../data/scoutLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { mailPath } from "../../data/mailLabels";
import { useRosterSize } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { QualityCapCard } from "./QualityCapCard";

const ANY = "";

export function OjeadorPage() {
  const gymState = useManagerStore((s) => s.gymState);
  const gameDate = useManagerStore((s) => s.gameDate);
  const scouting = useManagerStore((s) => s.scouting);
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const rosterSize = useRosterSize();
  const hireScout = useManagerStore((s) => s.hireScout);
  const freeScoutSearch = useManagerStore((s) => s.freeScoutSearch);
  const [target, setTarget] = useState(ANY);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const scouts = listScouts();
  const full = scouting.missions.length >= scoutingConfig.maxActive;
  const waiting = openReports(mailbox, gymId);
  const slots = boxerSlots(gymState);
  const freeDay = isFreeSearchDay(gameDate);
  const freeOk = canFreeSearch(scouting, gameDate);
  const rosterFull = rosterSize >= slots;

  function send(scoutId: string) {
    const res = hireScout({ scoutId, weightClass: target === ANY ? null : target });
    setNotice(
      res.ok
        ? {
            ok: true,
            text: `${scoutLabel(scoutId)} salió a buscar. Vuelve el ${formatGameDate(res.returnsOn)} y su informe llega al Correo.`,
          }
        : { ok: false, text: res.reason },
    );
  }

  return (
    <section className="flex flex-col gap-5 pb-8" data-testid="scout-page">
      <header>
        <h1 className="font-display text-2xl">Ojeador</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Paga una tarifa y el ojeador sale a buscar {prospectTalentText()}. Tarda unos días de
          juego y su informe llega al Correo, con una descripción y rangos aproximados. La ficha completa
          se ve al fichar. Con más fama del gym se desbloquean ojeadores mejores y prospectos mejores.
        </p>
      </header>

      <div className="grid grid-cols-3 gap-2 text-center text-xs" data-testid="scout-status">
        <div className="rounded-md border border-white/10 bg-white/5 p-2">
          <p className="text-[var(--color-muted)]">Caja</p>
          <p className={`font-display text-lg ${gymState.cash < 0 ? "text-red-300" : ""}`} data-testid="scout-cash">
            {formatMoney(gymState.cash)}
          </p>
        </div>
        <div className="rounded-md border border-white/10 bg-white/5 p-2">
          <p className="text-[var(--color-muted)]">Fama del gym</p>
          <p className="font-display text-lg" data-testid="scout-fame">
            {formatFame(gymState.popularity)}
          </p>
        </div>
        <div className="rounded-md border border-white/10 bg-white/5 p-2">
          <p className="text-[var(--color-muted)]">Cupos</p>
          <p className="font-display text-lg" data-testid="scout-slots">
            {rosterSize}/{slots}
          </p>
        </div>
      </div>

      {rosterFull && (
        <p
          className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-xs"
          data-testid="scout-roster-full"
        >
          Tu plantilla está llena ({rosterSize}/{slots}). Puedes mandar ojeadores igual: para fichar al
          prospecto necesitarás un cupo libre antes de que venza el informe.
        </p>
      )}

      <QualityCapCard popularity={gymState.popularity} />

      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="scout-free-sunday"
      >
        <h2 className="font-display text-lg">Búsqueda gratis (domingo)</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          1× por domingo, sin espera de informe. Prospectos
          jóvenes con rasgos especiales (leyenda = la más rara: moves únicos y
          bonus de entrenamiento).
        </p>
        <Button
          className="mt-2 w-full"
          disabled={!freeOk}
          data-testid="scout-free-search"
          onClick={() => {
            const res = freeScoutSearch({
              weightClass: target === ANY ? null : target,
            });
            setNotice(
              res.ok
                ? {
                    ok: true,
                    text: "Búsqueda gratis lista: el informe llegó al Correo.",
                  }
                : { ok: false, text: res.reason },
            );
          }}
        >
          {freeDay
            ? freeOk
              ? "Buscar hoy (gratis)"
              : "Ya usada este domingo"
            : "Solo disponible el domingo"}
        </Button>
      </section>

      {notice && (
        <p
          className={`rounded-md border p-3 text-sm ${
            notice.ok ? "border-green-400/40 bg-green-500/10" : "border-amber-400/40 bg-amber-400/10"
          }`}
          role={notice.ok ? "status" : "alert"}
          data-testid="scout-notice"
        >
          {notice.text}
        </p>
      )}

      <section className="flex flex-col gap-2" data-testid="scout-active">
        <h2 className="font-display text-lg">En marcha</h2>
        {scouting.missions.map((m) => (
          <article
            key={m.id}
            className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
            data-testid="scout-mission"
          >
            <p className="font-semibold">{scoutLabel(m.scoutId)} está buscando</p>
            <p className="text-xs text-[var(--color-muted)]">
              {missionTarget(m)} · {missionDaysLeft(m, gameDate)}
            </p>
          </article>
        ))}
        {waiting.map((m) => (
          <Link
            key={m.id}
            to={mailPath(m.id)}
            className="rounded-md border border-brand/50 bg-brand/10 p-3 text-sm"
            data-testid="scout-waiting"
          >
            <p className="font-semibold">Informe por responder</p>
            <p className="mt-0.5 line-clamp-2 text-xs text-white/80">{m.report.description}</p>
            <p className="mt-1 text-xs text-brand-light">Ver informe en el Correo →</p>
          </Link>
        ))}
        {!full && (
          <article
            className="rounded-md border border-dashed border-white/20 bg-white/[0.03] p-3 text-sm"
            data-testid="scout-empty-slot"
          >
            <p className="font-semibold text-[var(--color-muted)]">Cupo de ojeador libre</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Contrata una búsqueda abajo para mandar un ojeador.
            </p>
          </article>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg">Contratar una búsqueda</h2>
        <label className="flex flex-col gap-1.5 text-sm" htmlFor="scout-class">
          Categoría que buscas
          <select
            id="scout-class"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3 py-2"
            data-testid="scout-class"
          >
            <option value={ANY}>Cualquiera</option>
            {weightClassOptions().map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        {full && (
          <p className="text-xs text-brand-light" data-testid="scout-busy">
            {scoutingConfig.maxActive === 1
              ? "Ya tienes un ojeador buscando: espera a que vuelva con el informe."
              : `Ya hay ${scoutingConfig.maxActive} ojeadores buscando: espera a que vuelva uno.`}
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {scouts.map((s) => {
            const unlocked = scoutUnlocked(s, gymState.popularity);
            const poor = gymState.cash < s.fee;
            return (
              <li
                key={s.id}
                className={`rounded-md border p-3 ${unlocked ? "border-white/10 bg-white/5" : "border-white/10 bg-black/20 opacity-80"}`}
                data-testid={`scout-${s.id}`}
                data-locked={!unlocked}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base">{s.label}</h3>
                    <p className="text-xs text-[var(--color-muted)]">{s.blurb}</p>
                  </div>
                  {!unlocked && (
                    <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase">
                      Fama {s.fame}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm font-semibold">{scoutSummary(s)}</p>
                {unlocked ? (
                  <>
                    <p className="mt-0.5 text-xs text-white/80" data-testid={`scout-best-${s.id}`}>
                      Mejor prospecto posible con tu fama:{" "}
                      <span className="font-semibold">{qualityLabel(bestQualityOf(s, gymState.popularity))}</span>
                    </p>
                    {poor && (
                      <p className="mt-1 text-xs text-brand-light" data-testid={`scout-poor-${s.id}`}>
                        Te faltan {formatMoney(s.fee - Math.max(0, gymState.cash))} para la tarifa.
                      </p>
                    )}
                    <Button
                      className="mt-2 w-full"
                      onClick={() => send(s.id)}
                      disabled={full || poor}
                      data-testid={`scout-send-${s.id}`}
                    >
                      Enviar a buscar ({daysText(s.days)})
                    </Button>
                  </>
                ) : (
                  <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid={`scout-lock-${s.id}`}>
                    Se desbloquea con fama {s.fame} del gym (tienes {formatFame(gymState.popularity)}).
                    Gana peleas para subirla.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}
