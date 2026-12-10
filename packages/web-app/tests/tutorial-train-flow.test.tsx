import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";

const store = () => useManagerStore.getState();
const DATE = "2026-04-01";

function seedAfterFight1() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-tutorial-train");
  store().setGym({
    name: "Gym Tutorial",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
  });
  useManagerStore.setState({
    gameDate: DATE,
    gymState: {
      ...store().gymState,
      cash: 1000,
      weekBalanceStart: 1000,
      asOf: DATE,
      weekStart: DATE,
      lastActivityDate: DATE,
    },
  });
  const boxer = store().addBoxer({
    name: "Nico Rojas",
    nickname: "El Novato",
    weightClass: "welter",
    fuerza: 50,
    agilidad: 55,
    vitalidad: 48,
    style: "estilista",
    learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
    learnedStances: ["orthodox", "southpaw"],
    skills: { jab: 35, cross: 32 },
    age: 20,
    heightCm: 175,
    tutorialChosenMoves: ["jab", "cross"],
  });
  const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
  store().acceptTutorial(mail.id);
  const intro = store().acknowledgeTutorialIntro();
  if (!intro.ok) throw new Error(intro.reason);
  store().finishEvent(intro.eventId, {
    outcome: "win",
    method: "decision",
    summary: "Victoria tutorial",
    finishedAt: new Date().toISOString(),
  });
  expect(store().tutorial.phase).toBe("post_fight1");
  return boxer;
}

function renderTraining(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/entrenamiento" element={<TrainingPage />} />
        <Route
          path="/evento/:id/prep"
          element={<p data-testid="prep-route">prep</p>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function planAndApply() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId("day-1-slot-1"));
  await user.click(screen.getByTestId("session-cuerda"));
  await user.click(screen.getByTestId("confirm-training"));
  await user.click(screen.getByTestId("confirm-training-accept"));
}

describe("tutorial: entrenar después de la pelea 1", () => {
  beforeEach(() => {
    seedAfterFight1();
  });

  it("runTutorialTraining avanza también desde post_fight1 (sin charla)", () => {
    const res = store().runTutorialTraining();
    expect(res.ok).toBe(true);
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
    expect(store().tutorial.tutorialDay).toBe(
      2 * tutorialConfig.daysBetweenFights,
    );
    expect(store().gameDate).toBe(DATE);
  });

  it("el botón Entrenar de Inicio (sin ?tutorial=1) avanza a la pelea 2", async () => {
    const boxer = store().tutorial.boxerId!;
    renderTraining(`/entrenamiento?boxeador=${boxer}&evento=x`);
    expect(screen.getByTestId("tutorial-training-hint")).toBeInTheDocument();
    await planAndApply();
    expect(await screen.findByTestId("prep-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
    expect(store().gameDate).toBe(DATE);
  });

  it("partida ya bloqueada (entrenó sin avanzar el tutorial) puede seguir", async () => {
    const boxerId = store().tutorial.boxerId!;
    // Old behavior: plain training on the frozen tutorial day.
    expect(
      store().trainBoxer(boxerId, [{ sessions: [{ type: "cuerda" }] }]).ok,
    ).toBe(true);
    expect(store().acknowledgeTutorialPostFight1().ok).toBe(true);
    expect(store().tutorial.phase).toBe("train1");

    renderTraining(`/entrenamiento?boxeador=${boxerId}&tutorial=1`);
    expect(screen.queryByTestId("confirm-training")).not.toBeInTheDocument();
    expect(screen.getByTestId("tutorial-trained-today")).toHaveTextContent(
      tutorialConfig.copy.trainingDoneContinue,
    );
    await userEvent.setup().click(
      screen.getByTestId("tutorial-continue-after-train"),
    );
    expect(await screen.findByTestId("prep-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
  });
});
