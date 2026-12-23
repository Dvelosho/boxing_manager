import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ENGINE_VERSION } from "@boxing-manager/sim-core/bout";
import {
  advanceQuickBattle,
  createQuickBattle,
  type QuickBattleDoc,
  type QuickFighterSnapshot,
} from "@boxing-manager/sim-core/quickBattle";
import { normalizeRoundPlan, type RoundPlan } from "@boxing-manager/sim-core/types";
import { QuickBattleResultPage } from "../src/components/quickBattle/QuickBattleResultPage";
import { quickBattleResultView } from "../src/data/quickBattleResult";
import { useManagerStore } from "../src/stores/managerStore";

const battleRef: { current: QuickBattleDoc | null } = { current: null };

vi.mock("../src/lib/quickBattleCloud", () => ({
  quickBattleEnabled: () => true,
  clearQuickBattle: async () => undefined,
  listenQuickBattle: (_id: string, onChange: (battle: QuickBattleDoc | null) => void) => {
    onChange(battleRef.current);
    return () => undefined;
  },
}));

function fighter(name: string, style: string): QuickFighterSnapshot {
  return {
    boxerId: `boxer-${name}`,
    name,
    nickname: "",
    weightClass: "welter",
    primaries: { fuerza: 50, agilidad: 50, vitalidad: 50 },
    style,
    skills: { jab: 40, cross: 40, hook: 35, esquiva: 30 },
    combosSkill: 0,
    learnedCombos: [],
    learnedGuards: ["alta", "philly_shell"],
  };
}

function plan(tactica: RoundPlan["tactica"], guardia: string): RoundPlan {
  return normalizeRoundPlan({
    postura: "orthodox",
    guardia,
    tactica,
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot5: "esquiva",
  });
}

function finishedBattle(): QuickBattleDoc {
  const created = createQuickBattle({
    id: "qb-result",
    now: 1_000,
    weightClass: "welter",
    waiter: {
      uid: "uid-a",
      gymId: "gym-a",
      gymName: "Gym A",
      boxerId: "boxer-Ana",
      name: "Ana",
      nickname: "",
      weightClass: "welter",
      fighter: fighter("Ana", "estilista"),
    },
    challenger: {
      uid: "uid-b",
      gymId: "gym-b",
      gymName: "Gym B",
      boxerId: "boxer-Beto",
      name: "Beto",
      nickname: "",
      weightClass: "welter",
      fighter: fighter("Beto", "fajador"),
    },
  });
  const plansA = [
    plan("defensiva", "alta"),
    plan("ofensiva", "alta"),
    plan("normal", "philly_shell"),
  ];
  const plansB = [
    plan("ofensiva", "philly_shell"),
    plan("normal", "alta"),
    plan("defensiva", "alta"),
  ];
  const ready: QuickBattleDoc = {
    ...created,
    status: "countdown",
    fightStartsAt: 2_000,
    a: { ...created.a, ready: true, plan: plansA, draft: plansA },
    b: { ...created.b, ready: true, plan: plansB, draft: plansB },
  };
  const fought = advanceQuickBattle(ready, 2_000);
  expect(fought.result?.engineVersion).toBe(ENGINE_VERSION);
  return fought;
}

describe("resultado de batalla rápida", () => {
  it("arma caras, planes y el detalle de cada round", () => {
    const battle = finishedBattle();
    const view = quickBattleResultView(battle);
    expect(view).not.toBeNull();
    expect(view!.plans.a.moves).toEqual(
      expect.arrayContaining(["Jab", "Cross (recto)", "Hook (gancho)", "Esquivar"]),
    );
    expect(view!.plans.a.tactics).toEqual(
      expect.arrayContaining(["Defensiva", "Ofensiva", "Normal"]),
    );
    expect(view!.plans.b.guards).toEqual(
      expect.arrayContaining(["Philly Shell", "Guardia alta"]),
    );
    expect(view!.rounds.length).toBeGreaterThan(0);
    const first = view!.rounds[0]!;
    expect(first.tacticWinner).toBe("a");
    expect(first.tacticLine).toMatch(/gana la táctica Defensiva de Ana/);
    expect(first.a.guardLabel).toBe("Guardia alta");
    expect(first.b.guardLabel).toBe("Philly Shell");
    expect(first.a.tacticLabel).toBe("Defensiva");
    expect(first.b.tacticLabel).toBe("Ofensiva");
    expect(first.a.damageTaken).toBeGreaterThanOrEqual(0);
    expect(first.b.punchesThrown).toBeGreaterThan(0);
    expect(view!.summary.punches.a.thrown).toBeGreaterThan(0);
  });

  it("muestra el resultado de evento y el detalle por round", () => {
    localStorage.clear();
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-a");
    battleRef.current = finishedBattle();
    render(
      <MemoryRouter initialEntries={["/batalla-rapida/qb-result/resultado"]}>
        <Routes>
          <Route path="/batalla-rapida/:id/resultado" element={<QuickBattleResultPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("quick-battle-result")).toBeInTheDocument();
    expect(screen.getByTestId("quick-battle-outcome")).toHaveTextContent(
      /Victoria|Derrota|Empate/,
    );
    expect(screen.getByTestId("quick-result-face-a")).toBeInTheDocument();
    expect(screen.getByTestId("quick-result-face-b")).toBeInTheDocument();
    expect(screen.getByTestId("quick-battle-stats")).toHaveTextContent("Golpes conectados");
    expect(screen.getByTestId("quick-battle-stats")).toHaveTextContent("Caídas provocadas");
    expect(screen.getByTestId("quick-battle-plans")).toHaveTextContent("Movimientos");
    expect(screen.getByTestId("quick-battle-plans")).toHaveTextContent("Guardias");
    expect(screen.getByTestId("quick-battle-round-1")).toHaveTextContent(
      /gana la táctica Defensiva/,
    );
    expect(screen.getByTestId("quick-battle-round-1")).toHaveTextContent("Daño recibido");
    expect(screen.getByTestId("quick-battle-round-1")).toHaveTextContent("Golpes");
    expect(screen.getByTestId("quick-battle-round-1")).toHaveTextContent("Caídas");
    expect(screen.getByTestId("quick-battle-back-lobby")).toBeInTheDocument();
  });
});
