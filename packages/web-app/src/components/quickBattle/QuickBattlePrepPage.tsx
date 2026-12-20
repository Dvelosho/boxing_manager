import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import {
  QUICK_BATTLE_HEARTBEAT_MS,
  QUICK_BATTLE_ROUNDS,
  type QuickBattleDoc,
  type QuickBattleSide,
} from "@boxing-manager/sim-core/quickBattle";
import { RoundPreparation } from "../preparation/RoundPreparation";
import {
  usePreparationStore,
  type PrepFighterCard,
} from "../../stores/preparationStore";
import { useManagerStore } from "../../stores/managerStore";
import {
  availableStylesFor,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "../../data/boxerCreate";
import {
  cancelQuickBattle,
  clearQuickBattle,
  draftQuickBattle,
  heartbeatQuickBattle,
  listenQuickBattle,
  plansFromConfirmed,
  quickBattleEnabled,
  readyQuickBattle,
} from "../../lib/quickBattleCloud";
import { quickBattleWasWatched } from "../../lib/quickBattleWatch";
import { Button } from "../common/Button";

function cardFromSide(side: QuickBattleSide): PrepFighterCard {
  const skills =
    side.fighter.skills && Object.keys(side.fighter.skills).length > 0
      ? side.fighter.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL);
  return {
    id: side.boxerId,
    name: side.nickname ? `${side.name} «${side.nickname}»` : side.name,
    imageUrl: null,
    face: null,
    faceId: null,
    gymLogo: null,
    fuerza: side.fighter.primaries.fuerza,
    agilidad: side.fighter.primaries.agilidad,
    vitalidad: side.fighter.primaries.vitalidad,
    style: side.fighter.style,
    availableStyles: availableStylesFor(side.fighter.style),
    learnedStances: ["orthodox"],
    learnedGuards:
      side.fighter.learnedGuards.length > 0
        ? side.fighter.learnedGuards
        : ["alta", "baja"],
    skills,
    combosSkill: side.fighter.combosSkill,
    learnedCombos: [...side.fighter.learnedCombos],
  };
}

function currentPlans(): ReturnType<typeof plansFromConfirmed> {
  const state = usePreparationStore.getState();
  return plansFromConfirmed(state.plansByRound, state.totalRounds || QUICK_BATTLE_ROUNDS);
}

/** 30-second live prep. Listo locks the plan; timeout uses the current draft. */
export function QuickBattlePrepPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const uid = useManagerStore((s) => s.uid);
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const [battle, setBattle] = useState<QuickBattleDoc | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [readySent, setReadySent] = useState(false);
  const cloud = quickBattleEnabled();

  const mine = useMemo(() => {
    if (!battle || !uid) return null;
    if (battle.a.uid === uid) return battle.a;
    if (battle.b.uid === uid) return battle.b;
    return null;
  }, [battle, uid]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!cloud || !id) return;
    return listenQuickBattle(id, setBattle);
  }, [cloud, id]);

  useEffect(() => {
    if (!battle || !mine || !uid) return;
    const rival = battle.a.uid === uid ? battle.b : battle.a;
    configureMatch({
      matchId: battle.id,
      eventType: "friendly",
      rounds: QUICK_BATTLE_ROUNDS,
      player: cardFromSide(mine),
      rival: cardFromSide(rival),
    });
  }, [battle?.id, mine?.boxerId, uid, configureMatch]);

  useEffect(() => {
    if (!cloud || !battle || battle.status === "cancelled" || battle.status === "fight") {
      return;
    }
    const pulse = () => {
      void heartbeatQuickBattle().catch(() => undefined);
      if (!mine?.ready && !readySent) {
        const plans = currentPlans();
        if (plans.length > 0) void draftQuickBattle(plans).catch(() => undefined);
      }
    };
    pulse();
    const t = window.setInterval(pulse, QUICK_BATTLE_HEARTBEAT_MS);
    return () => window.clearInterval(t);
  }, [cloud, battle?.id, battle?.status, mine?.ready, readySent]);

  useEffect(() => {
    if (!battle) return;
    if (battle.status === "cancelled") {
      void clearQuickBattle().catch(() => undefined);
      navigate("/batalla-rapida", { replace: true });
      return;
    }
    if (battle.status === "fight") {
      if (quickBattleWasWatched(battle.id)) {
        navigate("/batalla-rapida", { replace: true });
        return;
      }
      navigate(`/batalla-rapida/${battle.id}/pelea`, { replace: true });
    }
  }, [battle, navigate]);

  if (!cloud) return <Navigate to="/batalla-rapida" replace />;
  if (!battle) {
    return <p className="p-4 text-sm text-[var(--color-muted)]">Cargando preparación…</p>;
  }
  if (!mine) return <Navigate to="/batalla-rapida" replace />;

  const prepLeft = Math.max(0, Math.ceil((battle.prepEndsAt - now) / 1000));
  const startLeft =
    battle.fightStartsAt != null
      ? Math.max(0, Math.ceil((battle.fightStartsAt - now) / 1000))
      : null;
  const locked = mine.ready || readySent || battle.status === "countdown";

  return (
    <section className="flex flex-col gap-3" data-testid="quick-battle-prep">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-xl">Preparación</h1>
          <p className="text-sm text-[var(--color-muted)]" data-testid="quick-battle-prep-timer">
            {battle.status === "countdown" && startLeft != null
              ? `La pelea empieza en ${startLeft} s`
              : `Quedan ${prepLeft} s`}
          </p>
        </div>
        <Button
          variant="secondary"
          className="text-xs"
          onClick={() => {
            void cancelQuickBattle().finally(() => navigate("/batalla-rapida"));
          }}
          data-testid="quick-battle-cancel"
        >
          Salir
        </Button>
      </div>
      {locked && battle.status !== "countdown" && (
        <p className="rounded-md border border-white/10 bg-white/5 p-3 text-sm" data-testid="quick-battle-waiting-ready">
          Listo. Esperando al rival.
        </p>
      )}
      <RoundPreparation
        confirmLabel="Listo"
        confirmDisabled={locked}
        showPercents={false}
        onConfirm={(confirmed) => {
          const plans = plansFromConfirmed(confirmed.plansByRound, confirmed.rounds);
          setReadySent(true);
          void readyQuickBattle(plans).catch(() => setReadySent(false));
        }}
      />
    </section>
  );
}
