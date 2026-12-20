import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { potentialOf } from "@boxing-manager/sim-core/scouting";
import { bodyLine, weightClassLabel } from "../../data/bodyLabels";
import { styleDisplayLabel } from "../../data/boxerCreate";
import { resolveBoxerFace, type BoxerFaceSpec } from "../../data/boxerFaces";
import { RADAR_MAX, radarStats } from "../../data/boxerStats";
import { formatDelta, formatMoney, formatPopularity } from "../../data/economyLabels";
import {
  boxerFightHistory,
  METHOD_LABEL,
  OUTCOME_LABEL,
  type FightHistoryEntry,
} from "../../data/fightHistory";
import { potentialLabel } from "../../data/scoutLabels";
import { boxerValor, toProfile } from "../../data/boxerTraining";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { TrainingSectionBody } from "../training/TrainingSections";
import { BoxerFaceEditor } from "./BoxerFaceEditor";
import { BoxerFacePortrait } from "./BoxerFacePortrait";
import { BoxerMovesBoard } from "./BoxerMovesBoard";
import { FatigueMeter } from "./FatigueMeter";
import { MovePresetsSection } from "./MovePresetsSection";
import { StatRadar } from "./StatRadar";

type ProfileSection = "ficha" | "movimientos" | "presets";

function profileSectionFromHash(hash: string): ProfileSection {
  if (hash === "#movimientos") return "movimientos";
  if (hash === "#presets") return "presets";
  return "ficha";
}

const OUTCOME_TONE: Record<FightHistoryEntry["outcome"], string> = {
  win: "bg-emerald-500/20 text-emerald-200",
  loss: "bg-red-500/20 text-red-200",
  draw: "bg-white/10 text-white",
};

function FightRow({ fight }: { fight: FightHistoryEntry }) {
  const noteId = `replay-note-${fight.eventId}`;
  return (
    <li
      className="flex flex-col gap-2 rounded-md border border-white/10 bg-white/5 p-3"
      data-testid="fight-history-item"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-xs font-semibold ${OUTCOME_TONE[fight.outcome]}`}
            >
              {OUTCOME_LABEL[fight.outcome]}
            </span>
            <span className="truncate text-sm font-semibold">vs {fight.rivalName}</span>
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid="fight-history-method">
            {METHOD_LABEL[fight.method]}
            {fight.round ? ` · asalto ${fight.round}` : ""}
          </p>
        </div>
        <time className="shrink-0 text-xs tabular-nums text-[var(--color-muted)]" dateTime={fight.date}>
          {fight.date}
        </time>
      </div>
      <p className="flex gap-3 text-xs" data-testid="fight-history-economy">
        <span>
          Premio{" "}
          <strong className="tabular-nums">
            {fight.prize === null ? "—" : formatMoney(fight.prize)}
          </strong>
        </span>
        <span>
          Popularidad{" "}
          <strong
            className={`tabular-nums ${
              fight.popularityDelta === null
                ? ""
                : fight.popularityDelta >= 0
                  ? "text-emerald-300"
                  : "text-red-300"
            }`}
          >
            {fight.popularityDelta === null ? "—" : formatDelta(fight.popularityDelta)}
          </strong>
        </span>
      </p>
      {fight.replay.ok ? (
        <Link
          to={`/evento/${fight.eventId}/repeticion`}
          className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-3 py-2 text-sm font-semibold"
          data-testid="fight-replay"
        >
          Ver de nuevo la pelea
        </Link>
      ) : (
        <>
          <Button
            variant="secondary"
            disabled
            aria-describedby={noteId}
            data-testid="fight-replay"
          >
            Ver de nuevo la pelea
          </Button>
          <p
            id={noteId}
            className="rounded border border-amber-400/30 bg-amber-400/10 p-2 text-xs"
            data-testid="fight-replay-note"
          >
            {fight.replay.message}
          </p>
        </>
      )}
    </li>
  );
}

/** Boxer sheet: header, radar of the six derived stats and fight history. */
export function BoxerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const boxer = useManagerStore((s) => (id ? s.getBoxer(id) : undefined));
  const updateBoxer = useManagerStore((s) => s.updateBoxer);
  const gym = useManagerStore((s) => s.gym);
  const gameDate = useManagerStore((s) => s.gameDate);
  const events = useManagerStore((s) => s.events);
  const boxers = useManagerStore((s) => s.boxers);
  const [faceEditOpen, setFaceEditOpen] = useState(false);
  const [draftFace, setDraftFace] = useState<BoxerFaceSpec | null>(null);

  const stats = useMemo(() => (boxer ? radarStats(boxer) : []), [boxer]);
  const history = useMemo(
    () => (boxer ? boxerFightHistory(events, boxers, boxer.id) : []),
    [events, boxers, boxer],
  );
  const face = useMemo(
    () => (boxer ? resolveBoxerFace(boxer) : null),
    [boxer],
  );

  const { hash } = useLocation();
  const hasBoxer = boxer !== undefined;
  const [section, setSection] = useState<ProfileSection>(() =>
    profileSectionFromHash(hash),
  );
  useEffect(() => {
    setSection(profileSectionFromHash(hash));
  }, [hash]);
  useEffect(() => {
    if (hasBoxer && hash === "#historial") {
      document.getElementById("historial")?.scrollIntoView();
    }
  }, [hasBoxer, hash]);

  if (!boxer || !face) return <Navigate to="/boxeadores" replace />;

  const injured = Boolean(boxer.injury && gameDate < boxer.injury.untilDate);
  const canEditFace = !boxer.isRival;

  function openFaceEditor() {
    setDraftFace(resolveBoxerFace(boxer!));
    setFaceEditOpen(true);
  }

  function saveFace() {
    if (!draftFace || !boxer) return;
    updateBoxer(boxer.id, { face: draftFace });
    setFaceEditOpen(false);
    setDraftFace(null);
  }

  return (
    <section className="flex flex-col gap-6" data-testid="boxer-profile">
      <div className="flex flex-col items-start gap-2">
        <BoxerFacePortrait face={face} boxerId={boxer.id} className="mx-0" />
        {canEditFace && (
          <Button
            type="button"
            variant="secondary"
            className="!min-h-touch"
            onClick={openFaceEditor}
            data-testid="boxer-face-edit"
          >
            Editar cara
          </Button>
        )}
      </div>
      {canEditFace && draftFace && (
        <Modal
          open={faceEditOpen}
          title="Editar cara"
          onClose={() => {
            setFaceEditOpen(false);
            setDraftFace(null);
          }}
        >
          <div className="overflow-y-auto px-4 py-3" data-testid="boxer-face-edit-modal">
            <BoxerFaceEditor value={draftFace} onChange={setDraftFace} compact />
            <Button
              className="mt-4 w-full"
              onClick={saveFace}
              data-testid="boxer-face-edit-save"
            >
              Guardar cara
            </Button>
          </div>
        </Modal>
      )}
      <header
        className={
          injured
            ? "flex items-start justify-between gap-3 rounded-md border border-red-400/25 bg-red-950/35 p-3"
            : "flex items-start justify-between gap-3"
        }
        data-injured={injured ? "true" : "false"}
      >
        <div className="min-w-0">
          <h1 className="font-display text-2xl">
            {injured && (
              <span className="mr-1.5 inline-block text-red-300/90" aria-label="Lesionado">
                ✕
              </span>
            )}
            {boxer.name}
          </h1>
          {boxer.nickname && (
            <p className="text-xs text-[var(--color-muted)]">«{boxer.nickname}»</p>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {boxer.isRival
              ? (boxer.gymName ?? "Rival del circuito")
              : (gym?.name ?? "Tu gym")}{" "}
            ·{" "}
            {weightClassLabel(boxer.weightClass)} ·{" "}
            <span data-testid="profile-style">{styleDisplayLabel(boxer.style)}</span>
          </p>
          <p className="mt-1 text-xs">
            {boxer.age} años · {bodyLine(boxer)}
          </p>
          {!boxer.isRival && (
            <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid="profile-potential">
              {potentialLabel(potentialOf(boxer))}
            </p>
          )}
          {injured && boxer.injury && (
            <p className="mt-1 text-xs text-amber-300" data-testid="profile-injury">
              Lesión {boxer.injury.severity} ({boxer.injury.source}) hasta{" "}
              {boxer.injury.untilDate}
            </p>
          )}
          {!boxer.isRival && (
            <div className="mt-2 max-w-xs">
              <FatigueMeter fatigue={boxer.fatigue ?? 0} testId="profile-fatigue" />
            </div>
          )}
        </div>
      </header>

      <dl className="grid grid-cols-3 gap-2 text-center" data-testid="profile-status">
        <div className="rounded-md bg-white/5 p-2">
          <dt className="text-xs text-[var(--color-muted)]">Récord</dt>
          <dd className="font-display text-lg tabular-nums">
            {boxer.wins}-{boxer.losses}-{boxer.draws}
          </dd>
        </div>
        <div className="rounded-md bg-white/5 p-2">
          <dt className="text-xs text-[var(--color-muted)]">Popularidad</dt>
          <dd className="font-display text-lg tabular-nums">{formatPopularity(boxer.popularity)}</dd>
        </div>
        <div className="rounded-md bg-white/5 p-2">
          <dt className="text-xs text-[var(--color-muted)]">Valor</dt>
          <dd
            className="font-display text-lg tabular-nums"
            data-testid="profile-valor"
            title="Sube con stats, movimientos y guardias"
          >
            {Math.round(boxer.valor ?? boxerValor(boxer))}
          </dd>
        </div>
      </dl>
      <p className="text-center text-[11px] text-[var(--color-muted)]">
        FUE {Math.floor(boxer.fuerza)} · AGI {Math.floor(boxer.agilidad)} · VIT{" "}
        {Math.floor(boxer.vitalidad)}
      </p>

      {!boxer.isRival && (
        <div
          role="tablist"
          aria-label="Secciones del perfil"
          className="grid grid-cols-3 gap-1 rounded-md border border-white/10 bg-white/5 p-1"
          data-testid="profile-sections"
        >
          {(
            [
              ["ficha", "Ficha"],
              ["movimientos", "Movimientos"],
              ["presets", "Presets"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              data-testid={`profile-section-${id}`}
              className={`touch-target rounded px-1 text-xs font-semibold sm:text-sm ${
                section === id ? "bg-brand text-white" : "text-white/70 hover:bg-white/10"
              }`}
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {(boxer.isRival || section === "ficha") && (
      <>
      <section aria-labelledby="radar-title" className="rounded-md border border-white/10 p-3">
        <h2 id="radar-title" className="font-display text-lg">
          Stats de combate
        </h2>
        <p className="text-xs text-[var(--color-muted)]">
          Derivados de FUE, AGI y VIT
          {boxer.style
            ? " con el estilo, igual que en la pelea."
            : " (sin estilo definido aún); igual que en la pelea."}
        </p>
        <StatRadar stats={stats} max={RADAR_MAX} />
        <ul className="mt-2 flex flex-col gap-2" data-testid="stat-list">
          {stats.map((s) => (
            <li key={s.key} className="text-sm">
              <div className="flex justify-between gap-2">
                <span>{s.label}</span>
                <span className="font-semibold tabular-nums">{Math.round(s.value)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10" aria-hidden="true">
                <div
                  className="h-full rounded bg-brand-light"
                  style={{ width: `${Math.min(100, (s.value / RADAR_MAX) * 100)}%` }}
                />
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">{s.formula}</p>
            </li>
          ))}
        </ul>
      </section>

      {!boxer.isRival && (
        <section
          className="rounded-md border border-white/10 p-3"
          data-testid="profile-guardias"
        >
          <TrainingSectionBody section="guardia" profile={toProfile(boxer)} />
        </section>
      )}

      {!boxer.isRival && (
        <section aria-labelledby="history-title" id="historial" className="scroll-mt-16">
          <h2 id="history-title" className="font-display text-lg">
            Historial de peleas
          </h2>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--color-muted)]" data-testid="fight-history-empty">
              Todavía no ha peleado.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-3" data-testid="fight-history">
              {history.map((f) => (
                <FightRow key={f.eventId} fight={f} />
              ))}
            </ul>
          )}
        </section>
      )}
      </>
      )}

      {!boxer.isRival && section === "movimientos" && (
        <div data-testid="profile-movimientos">
          <BoxerMovesBoard skills={boxer.skills ?? {}} />
        </div>
      )}

      {!boxer.isRival && section === "presets" && (
        <section
          className="rounded-md border border-white/10 p-3"
          data-testid="profile-move-presets"
          aria-label="Preset de movimientos"
        >
          <MovePresetsSection boxer={boxer} />
        </section>
      )}
    </section>
  );
}
