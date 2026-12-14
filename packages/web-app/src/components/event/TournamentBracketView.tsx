/**
 * Reusable single-elimination bracket: left + right halves converging on a
 * central trophy / champion slot (Tournament Schedule style).
 */
import type { TournamentInstance, TournamentMatch } from "@boxing-manager/sim-core/events";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";
import type { ManagerBoxer } from "../../data/types";

export type BracketFighter = {
  id: string;
  name: string;
  face?: ManagerBoxer["face"];
  faceId?: string | null;
  isNpc?: boolean;
};

type Props = {
  tournament: TournamentInstance;
  fighters: ReadonlyMap<string, BracketFighter>;
  /** Optional title above the bracket. */
  title?: string;
  className?: string;
  testId?: string;
};

function fighterOf(
  id: string | null | undefined,
  map: ReadonlyMap<string, BracketFighter>,
): BracketFighter | null {
  if (!id || id.startsWith("bye:")) return null;
  return map.get(id) ?? { id, name: id.slice(0, 8) };
}

function MatchCard({
  match,
  fighters,
  compact,
}: {
  match: TournamentMatch;
  fighters: ReadonlyMap<string, BracketFighter>;
  compact?: boolean;
}) {
  const a = fighterOf(match.boxerAId, fighters);
  const b = fighterOf(match.boxerBId, fighters);
  const done = match.status === "done" || match.status === "bye";
  const winner = match.winnerId;

  function row(f: BracketFighter | null, side: "a" | "b") {
    const won = done && f && winner === f.id;
    const lost = done && f && winner && winner !== f.id;
    return (
      <div
        className={`flex items-center gap-1.5 rounded px-1.5 py-1 ${
          won
            ? "bg-brand/25 ring-1 ring-brand/50"
            : lost
              ? "opacity-50"
              : "bg-black/30"
        }`}
        data-side={side}
        data-winner={won ? "true" : undefined}
      >
        {f ? (
          <BoxerFacePortrait
            face={f.face}
            faceId={f.faceId}
            boxerId={f.id}
            size="xs"
            className="shrink-0"
            testId={`bracket-face-${f.id}`}
          />
        ) : (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[9px] text-[var(--color-muted)]">
            ?
          </span>
        )}
        <span
          className={`min-w-0 truncate ${compact ? "text-[10px]" : "text-xs"} ${
            won ? "font-semibold text-white" : "text-white/90"
          }`}
        >
          {f?.name ?? "Por definir"}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex w-[9.5rem] flex-col gap-0.5 rounded-md border border-white/15 bg-gradient-to-b from-white/10 to-black/40 p-1 shadow-sm sm:w-40"
      data-testid={`bracket-match-${match.id}`}
      data-status={match.status}
    >
      {row(a, "a")}
      <div className="h-px bg-white/10" aria-hidden />
      {row(b, "b")}
    </div>
  );
}

function roundLabel(roundIndex: number, maxRound: number): string {
  if (roundIndex === maxRound) return "Final";
  if (roundIndex === maxRound - 1) return "Semifinales";
  if (roundIndex === 0) return "Cuartos";
  return `Ronda ${roundIndex + 1}`;
}

/**
 * Visual bracket for single-elim tournaments. Safe to reuse from EventsTab
 * and future tournament screens.
 */
export function TournamentBracketView({
  tournament,
  fighters,
  title,
  className = "",
  testId = "tournament-bracket",
}: Props) {
  const matches = tournament.matches.filter(
    (m) => !m.boxerAId?.startsWith("bye:") || !m.boxerBId?.startsWith("bye:"),
  );
  if (matches.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted)]" data-testid={testId}>
        El bracket se muestra al cerrar la inscripción.
      </p>
    );
  }

  const maxRound = Math.max(...matches.map((m) => m.roundIndex), 0);
  const byRound = new Map<number, TournamentMatch[]>();
  for (const m of matches) {
    const list = byRound.get(m.roundIndex) ?? [];
    list.push(m);
    byRound.set(m.roundIndex, list);
  }
  for (const [, list] of byRound) {
    list.sort((a, b) => a.slot - b.slot);
  }

  const final = (byRound.get(maxRound) ?? [])[0];
  const championId = final?.status === "done" ? final.winnerId : null;
  const champion = fighterOf(championId, fighters);

  // Split quarter/early rounds into left / right halves for the schedule look.
  const earlyRounds = Array.from({ length: Math.max(0, maxRound) }, (_, i) => i);
  const leftCols = earlyRounds.map((r) => {
    const list = byRound.get(r) ?? [];
    const mid = Math.ceil(list.length / 2);
    return list.slice(0, mid);
  });
  const rightCols = earlyRounds.map((r) => {
    const list = byRound.get(r) ?? [];
    const mid = Math.ceil(list.length / 2);
    return list.slice(mid);
  });

  return (
    <section
      className={`overflow-x-auto rounded-lg border border-white/10 bg-[radial-gradient(ellipse_at_center,_rgba(212,160,48,0.12),_transparent_55%),linear-gradient(180deg,rgba(20,24,32,0.95),rgba(8,10,14,0.98))] p-3 ${className}`}
      data-testid={testId}
      aria-label={title ?? "Llaves del torneo"}
    >
      {title && (
        <h3 className="mb-3 text-center font-display text-base tracking-wide text-amber-100/90">
          {title}
        </h3>
      )}

      <div className="flex min-w-[36rem] items-stretch justify-center gap-2 sm:gap-4">
        {/* Left half */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
          {leftCols.map((col, ri) => (
            <div
              key={`L-${ri}`}
              className="flex flex-col justify-around gap-3"
              data-round={ri}
              data-side="left"
            >
              <p className="text-center text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                {roundLabel(ri, maxRound)}
              </p>
              {col.map((m) => (
                <MatchCard key={m.id} match={m} fighters={fighters} compact />
              ))}
            </div>
          ))}
        </div>

        {/* Center trophy / final */}
        <div className="flex w-[7.5rem] shrink-0 flex-col items-center justify-center gap-2 sm:w-36">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/40 bg-gradient-to-b from-amber-300/30 to-amber-700/20 shadow-[0_0_24px_rgba(212,160,48,0.25)]"
            aria-hidden
            data-testid="bracket-trophy"
          >
            <svg viewBox="0 0 48 48" className="h-8 w-8 text-amber-300" fill="currentColor">
              <path d="M14 8h20v4c0 6.6-4.5 12-10 12S14 18.6 14 12V8z" opacity="0.95" />
              <path d="M10 10h4v4c0 2.2-1.3 4.2-3.2 4.8C9.5 17.2 8 14.8 8 12v-2h2zm24 0h4v2c0 2.8-1.5 5.2-3.8 6.8C32.3 18.2 31 16.2 31 14v-4h3z" />
              <rect x="21" y="24" width="6" height="8" rx="1" />
              <path d="M16 34h16l-2 6H18l-2-6z" />
            </svg>
          </div>
          {final && <MatchCard match={final} fighters={fighters} />}
          <div
            className="mt-1 w-full rounded-md border border-amber-400/30 bg-black/40 px-2 py-2 text-center"
            data-testid="bracket-champion"
          >
            <p className="text-[9px] uppercase tracking-wider text-amber-200/80">
              Campeón
            </p>
            {champion ? (
              <div className="mt-1 flex flex-col items-center gap-1">
                <BoxerFacePortrait
                  face={champion.face}
                  faceId={champion.faceId}
                  boxerId={champion.id}
                  size="sm"
                  testId="bracket-champion-face"
                />
                <p className="truncate text-xs font-semibold text-amber-50">
                  {champion.name}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                Por definir
              </p>
            )}
          </div>
        </div>

        {/* Right half (mirrored order so rounds converge inward) */}
        <div className="flex flex-1 items-center justify-start gap-2 sm:gap-3">
          {[...rightCols].reverse().map((col, idx) => {
            const ri = rightCols.length - 1 - idx;
            return (
              <div
                key={`R-${ri}`}
                className="flex flex-col justify-around gap-3"
                data-round={ri}
                data-side="right"
              >
                <p className="text-center text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                  {roundLabel(ri, maxRound)}
                </p>
                {col.map((m) => (
                  <MatchCard key={m.id} match={m} fighters={fighters} compact />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
