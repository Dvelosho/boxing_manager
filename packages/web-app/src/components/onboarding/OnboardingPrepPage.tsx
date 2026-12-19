import { useEffect, useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { RoundPreparation } from "../preparation/RoundPreparation";
import { toPrepCard } from "../event/EventPrepPage";
import {
  ONBOARDING_EVENT_ID,
  onboardingPlayerPlans,
  onboardingRivalPlans,
} from "../../data/onboarding";
import { useManagerStore } from "../../stores/managerStore";
import { usePreparationStore } from "../../stores/preparationStore";

export function OnboardingPrepPage() {
  const event = useManagerStore((s) => s.getEvent(ONBOARDING_EVENT_ID));
  const player = useManagerStore((s) =>
    event ? s.getBoxer(event.boxerId) : undefined,
  );
  const rival = useManagerStore((s) =>
    event ? s.getBoxer(event.rivalId) : undefined,
  );
  const updateEvent = useManagerStore((s) => s.updateEvent);
  const beginOnboardingDemo = useManagerStore((s) => s.beginOnboardingDemo);
  const onboarding = useManagerStore((s) => s.onboarding);
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const configured = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    beginOnboardingDemo();
  }, [beginOnboardingDemo]);

  useEffect(() => {
    if (!event || !player || !rival || configured.current) return;
    configured.current = true;
    const plans = onboardingPlayerPlans(event.rounds);
    configureMatch({
      matchId: event.id,
      eventType: event.eventType,
      rounds: event.rounds,
      player: toPrepCard(player),
      rival: toPrepCard(rival),
      tutorial: {
        fightIndex: 1,
        activeOffenseSlots: 4,
        activeDefenseSlots: 2,
        comboSlotEnabled: false,
        visibleMoveIds: null,
        introHint: null,
        popupBody:
          "Pon táctica ofensiva y guardia baja en todos los rounds. Los movimientos ya están elegidos. Si quieres, cambia los porcentajes: ningún golpe baja de 10%. Listo se activa cuando esté así.",
        guardStanceHint: null,
        comboHint: null,
        tacticHint: null,
        percentsHint: "Cada movimiento lleno usa al menos 10%.",
        percentsEnabled: true,
        lockStanceGuard: false,
        lockTactic: false,
        defaultStance: "orthodox",
        defaultGuard: "alta",
        fixedTactic: "normal",
        lockMoves: true,
        guardIds: ["alta", "baja", "philly_shell", "peek_a_boo", "cruzada"],
        requiredPlan: {
          "1": { tactica: "ofensiva", guardia: "baja" },
          "2": { tactica: "ofensiva", guardia: "baja" },
          "3": { tactica: "ofensiva", guardia: "baja" },
        },
        confirmLabel: "Listo",
        rivalPlans: onboardingRivalPlans(event.rounds),
      },
    });
    usePreparationStore.setState({
      plansByRound: plans,
      plan: plans["1"]!,
    });
  }, [configureMatch, event, player, rival]);

  if (onboarding.demoFightDone) {
    return <Navigate to="/" replace />;
  }
  if (event?.status === "done") {
    return <Navigate to="/onboarding/pelea/resultado" replace />;
  }
  if (event?.status === "fight") {
    return <Navigate to="/onboarding/pelea/combate" replace />;
  }
  if (!event || !player || !rival) {
    return <p className="p-4 text-sm">Preparando la pelea…</p>;
  }

  return (
    <RoundPreparation
      onConfirm={(confirmed) => {
        updateEvent(event.id, {
          status: "fight",
          preparation: {
            playerStyle: confirmed.playerStyle,
            plansByRound: confirmed.plansByRound,
            comboSlot: null,
          },
        });
        navigate("/onboarding/pelea/combate");
      }}
    />
  );
}
