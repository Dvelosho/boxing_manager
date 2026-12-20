import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { weightClassLabel } from "@boxing-manager/sim-core/body";
import {
  QUICK_BATTLE_HEARTBEAT_MS,
  type QuickBattleDoc,
} from "@boxing-manager/sim-core/quickBattle";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import {
  boxerToQuickFighter,
  challengeQuickBattle,
  clearQuickBattle,
  heartbeatQuickBattle,
  joinQuickBattle,
  leaveQuickBattleQueue,
  listenQuickBattle,
  listenQuickPlayer,
  listenQuickQueue,
  quickBattleEnabled,
  type QuickBattleEntry,
  type QuickQueueCard,
} from "../../lib/quickBattleCloud";
import { quickBattleShouldResumeFight } from "../../lib/quickBattleWatch";
import { Button } from "../common/Button";

function entryFor(
  boxer: ReturnType<typeof useRoster>[number],
  gymId: string,
  gymName: string,
): QuickBattleEntry {
  return {
    gymId,
    gymName,
    boxerId: boxer.id,
    name: boxer.name,
    nickname: boxer.nickname ?? "",
    weightClass: boxer.weightClass,
    fighter: boxerToQuickFighter(boxer),
  };
}

function secondsLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/** Lobby: pick a boxer, wait with Pelear, or tap a waiting rival. */
export function QuickBattleLobbyPage() {
  const navigate = useNavigate();
  const roster = useRoster();
  const gym = useManagerStore((s) => s.gym);
  const gymId = useManagerStore((s) => s.gymId());
  const uid = useManagerStore((s) => s.uid);
  const [boxerId, setBoxerId] = useState(roster[0]?.id ?? "");
  const boxer = roster.find((b) => b.id === boxerId) ?? roster[0];
  const [waiting, setWaiting] = useState<QuickQueueCard[]>([]);
  const [queued, setQueued] = useState(false);
  const [battle, setBattle] = useState<QuickBattleDoc | null>(null);
  const [battleId, setBattleId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const cloud = quickBattleEnabled();

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!cloud || !boxer) return;
    return listenQuickQueue(boxer.weightClass, setWaiting);
  }, [cloud, boxer?.weightClass]);

  useEffect(() => {
    if (!cloud || !uid) return;
    return listenQuickPlayer(uid, setBattleId);
  }, [cloud, uid]);

  useEffect(() => {
    if (!cloud || !battleId) {
      setBattle(null);
      return;
    }
    return listenQuickBattle(battleId, setBattle);
  }, [cloud, battleId]);

  useEffect(() => {
    if (!cloud || !uid) return;
    const beat = () => {
      void heartbeatQuickBattle().catch(() => undefined);
    };
    beat();
    const t = window.setInterval(beat, QUICK_BATTLE_HEARTBEAT_MS);
    return () => window.clearInterval(t);
  }, [cloud, uid, queued, battleId]);

  useEffect(() => {
    if (!battle) return;
    if (battle.status === "cancelled") {
      setNotice("La pelea se canceló. Puedes volver a buscar rival.");
      setQueued(false);
      void clearQuickBattle().catch(() => undefined);
      return;
    }
    if (battle.status === "fight") {
      if (quickBattleShouldResumeFight(battle.status, battle.id)) {
        navigate(`/batalla-rapida/${battle.id}/pelea`);
        return;
      }
      setQueued(false);
      setBattle(null);
      void clearQuickBattle().catch(() => undefined);
      return;
    }
    if (
      (battle.status === "prep" || battle.status === "countdown") &&
      now >= battle.prepOpensAt
    ) {
      navigate(`/batalla-rapida/${battle.id}/prep`);
    }
  }, [battle, navigate, now]);

  const rivals = useMemo(
    () => waiting.filter((card) => card.uid !== uid),
    [waiting, uid],
  );

  if (!boxer) {
    return (
      <section className="p-4" data-testid="quick-battle-no-boxer">
        <p>Necesitas un boxeador para la batalla rápida.</p>
        <Link to="/" className="mt-2 inline-block text-brand-light underline">
          Volver
        </Link>
      </section>
    );
  }

  if (!cloud) {
    return (
      <section className="flex flex-col gap-3 p-4" data-testid="quick-battle-offline">
        <h1 className="font-display text-2xl">Batalla rápida</h1>
        <p className="text-sm text-[var(--color-muted)]">
          La batalla rápida necesita la cuenta en la nube para encontrar a otro jugador.
        </p>
        <Link to="/" className="text-brand-light underline">
          Volver a Inicio
        </Link>
      </section>
    );
  }

  const found = battle && battle.status === "found";

  async function onFight() {
    if (!boxer || !gym) return;
    setBusy(true);
    setNotice(null);
    try {
      const active = await joinQuickBattle(entryFor(boxer, gymId, gym.name));
      if (active && active.status !== "cancelled" && active.status !== "fight") {
        setBattle(active);
      } else {
        setQueued(true);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "No se pudo entrar a la espera.");
    } finally {
      setBusy(false);
    }
  }

  async function onLeave() {
    setBusy(true);
    try {
      await leaveQuickBattleQueue();
      setQueued(false);
    } finally {
      setBusy(false);
    }
  }

  async function onChallenge(targetUid: string) {
    if (!boxer || !gym) return;
    setBusy(true);
    setNotice(null);
    try {
      const next = await challengeQuickBattle({
        ...entryFor(boxer, gymId, gym.name),
        targetUid,
      });
      setQueued(false);
      setBattle(next);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Ese rival ya no está disponible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-4" data-testid="quick-battle-lobby">
      <div>
        <h1 className="font-display text-2xl">Batalla rápida</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Elige un boxeador de {weightClassLabel(boxer.weightClass)}. Toca Pelear
          para esperar, o toca a quien ya está en la casilla.
        </p>
      </div>

      {roster.length > 1 && (
        <label className="flex flex-col gap-1 text-sm">
          Boxeador
          <select
            className="rounded-md border border-white/15 bg-black/30 px-3 py-2"
            value={boxer.id}
            disabled={queued || Boolean(found)}
            onChange={(e) => setBoxerId(e.target.value)}
            data-testid="quick-battle-boxer"
          >
            {roster.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nickname ? `${b.name} «${b.nickname}»` : b.name} ·{" "}
                {weightClassLabel(b.weightClass)}
              </option>
            ))}
          </select>
        </label>
      )}

      {notice && (
        <p className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm" data-testid="quick-battle-notice">
          {notice}
        </p>
      )}

      {found && battle && (
        <div
          className="rounded-md border border-brand/50 bg-brand/15 p-4 text-center"
          data-testid="quick-battle-found"
        >
          <p className="font-display text-xl">Rival encontrado</p>
          <p className="mt-1 text-sm text-white/80">
            Preparación en {secondsLeft(battle.prepOpensAt, now)} s
          </p>
        </div>
      )}

      <div className="flex gap-2">
        {!queued ? (
          <Button
            className="flex-1"
            disabled={busy || Boolean(found)}
            onClick={() => void onFight()}
            data-testid="quick-battle-fight"
          >
            Pelear
          </Button>
        ) : (
          <Button
            className="flex-1"
            variant="secondary"
            disabled={busy || Boolean(found)}
            onClick={() => void onLeave()}
            data-testid="quick-battle-leave"
          >
            Salir de la espera
          </Button>
        )}
      </div>

      <div data-testid="quick-battle-waiting">
        <h2 className="font-display text-lg">Esperando pelea</h2>
        {rivals.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Nadie está esperando en esta categoría.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {rivals.map((card) => (
              <li key={card.uid}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-md border border-white/10 bg-white/5 px-3 py-3 text-left"
                  disabled={busy || Boolean(found)}
                  onClick={() => void onChallenge(card.uid)}
                  data-testid={`quick-battle-rival-${card.uid}`}
                >
                  <span>
                    <span className="block font-semibold">
                      {card.nickname ? `${card.name} «${card.nickname}»` : card.name}
                    </span>
                    <span className="text-xs text-[var(--color-muted)]">
                      {card.gymName} · {weightClassLabel(card.weightClass)}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-brand-light">Retar</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link to="/" className="text-sm text-brand-light underline">
        Volver a Inicio
      </Link>
    </section>
  );
}
