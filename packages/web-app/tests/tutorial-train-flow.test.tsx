import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";
import { confirmTraining, pickSession } from "./helpers/training";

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
          path="/evento/:id"
          element={<p data-testid="event-hub-route">evento</p>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function planEsquivaAndApply() {
  const user = userEvent.setup();
  const unlock = screen.queryByTestId("tutorial-skill-unlock-ok");
  if (unlock) await user.click(unlock);
  await user.click(screen.getByTestId("train-slot-1"));
  expect(screen.queryByTestId("train-category-stats")).not.toBeInTheDocument();
  expect(screen.queryByTestId("session-descanso")).not.toBeInTheDocument();
  await user.click(screen.getByTestId("target-move-footwork_out"));
  await confirmTraining(user);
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
    expect(screen.getByTestId("tutorial-rest-cadence-tip")).toHaveTextContent(
      tutorialConfig.copy.restCadenceTip,
    );
    expect(store().tutorial.restCadenceTipShown).toBe(true);
    await planEsquivaAndApply();
    expect(await screen.findByTestId("tutorial-day-change")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-day-change-poster")).toHaveAttribute(
      "src",
      "/images/posters/victory.jpg",
    );
    await userEvent.setup().click(screen.getByTestId("tutorial-day-change-continue"));
    expect(await screen.findByTestId("event-hub-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
    expect(store().gameDate).toBe(DATE);
  });

  it("train1 solo permite Salir (bloqueo total)", async () => {
    const user = userEvent.setup();
    const boxer = store().tutorial.boxerId!;
    renderTraining(`/entrenamiento?boxeador=${boxer}&tutorial=1`);
    await user.click(screen.getByTestId("tutorial-skill-unlock-ok"));
    expect(screen.queryByTestId("train-stat-radar")).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/train-slot-/)).toHaveLength(1);
    await user.click(screen.getByTestId("train-slot-1"));
    expect(screen.queryByTestId("session-categories")).not.toBeInTheDocument();
    expect(screen.getByTestId("target-move-footwork_out")).toBeInTheDocument();
    expect(screen.queryByTestId("target-move-jab")).not.toBeInTheDocument();
  });

  it("el tip de descanso solo aparece una vez", () => {
    const boxer = store().tutorial.boxerId!;
    const first = renderTraining(`/entrenamiento?boxeador=${boxer}&tutorial=1`);
    expect(screen.getByTestId("tutorial-rest-cadence-tip")).toBeInTheDocument();
    expect(store().tutorial.restCadenceTipShown).toBe(true);
    first.unmount();
    renderTraining(`/entrenamiento?boxeador=${boxer}&tutorial=1`);
    expect(screen.queryByTestId("tutorial-rest-cadence-tip")).not.toBeInTheDocument();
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
    expect(await screen.findByTestId("tutorial-day-change")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId("tutorial-day-change-continue"));
    expect(await screen.findByTestId("event-hub-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
  });

  it("oculta la franja Ayer/Hoy/Mañ. en entrenamiento tutorial", () => {
    const boxer = store().tutorial.boxerId!;
    renderTraining(`/entrenamiento?boxeador=${boxer}&tutorial=1`);
    expect(screen.queryByTestId("train-calendar")).not.toBeInTheDocument();
    expect(screen.getByTestId("tutorial-skill-unlock-popup")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-training-hint")).toHaveTextContent(
      /Salir/i,
    );
  });

  it("regresión: entrenar → pelea 2 → sponsor → train2 → pelea 3 → fin", async () => {
    const user = userEvent.setup();
    const boxerId = store().tutorial.boxerId!;
    renderTraining(`/entrenamiento?boxeador=${boxerId}&tutorial=1`);
    expect(screen.getByTestId("tutorial-skill-unlock-ok")).toBeInTheDocument();
    await user.click(screen.getByTestId("tutorial-skill-unlock-ok"));
    await user.click(screen.getByTestId("train-slot-1"));
    await user.click(screen.getByTestId("target-move-footwork_out"));
    await confirmTraining(user);
    expect(await screen.findByTestId("tutorial-day-change")).toBeInTheDocument();
    await user.click(await screen.findByTestId("tutorial-day-change-continue"));
    expect(await screen.findByTestId("event-hub-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().gameDate).toBe(DATE);
    cleanup();

    const event2 = store().getEvent(store().tutorial.fightIds[1]!)!;
    expect(event2.tutorialRivalPlans?.["1"]?.tactica).toBe("ofensiva");
    store().finishEvent(event2.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 2",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.phase).toBe("sponsor_mail");
    expect(store().acknowledgeTutorialSponsor().ok).toBe(true);
    expect(store().tutorial.phase).toBe("train2");

    renderTraining(`/entrenamiento?boxeador=${boxerId}&tutorial=1`);
    expect(screen.getByTestId("tutorial-training-hint")).toHaveTextContent(
      /finalizar el día|evento aislado/,
    );
    await pickSession(user, 1, "stats", "cuerda");
    await confirmTraining(user);
    expect(await screen.findByTestId("tutorial-day-change")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-day-change-poster")).toHaveAttribute(
      "src",
      "/images/posters/poster2.jpg",
    );
    await user.click(screen.getByTestId("tutorial-day-change-continue"));
    expect(await screen.findByTestId("event-hub-route")).toBeInTheDocument();
    expect(store().tutorial.phase).toBe("fight3");
    expect(store().gameDate).toBe("2026-04-02");
    cleanup();

    const event3Id = store().tutorial.fightIds[2]!;
    store().finishEvent(event3Id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 3",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.status).toBe("completed");
    expect(store().tutorial.phase).toBe("done");

    renderTraining(`/entrenamiento?boxeador=${boxerId}`);
    expect(screen.queryByTestId("tutorial-training-hint")).not.toBeInTheDocument();
    const cal = screen.getByTestId("train-calendar");
    expect(cal).toHaveAttribute("data-mode", "normal");
  });
});
