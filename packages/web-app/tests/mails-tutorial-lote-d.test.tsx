import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { remainingBasicMoves, tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { AppShell } from "../src/components/layout/AppShell";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { mailPath } from "../src/data/mailLabels";
import { useManagerStore } from "../src/stores/managerStore";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "uid-lote-d-mails", email: "t@t.com" }, logout: vi.fn() }),
}));

const store = () => useManagerStore.getState();

function seedGym() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-lote-d-mails");
  store().setGym({
    name: "Gym Lote D",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
  });
  useManagerStore.setState({
    gameDate: "2026-04-01",
    gymState: {
      ...store().gymState,
      cash: 1000,
      weekBalanceStart: 1000,
      asOf: "2026-04-01",
      weekStart: "2026-04-01",
      lastActivityDate: "2026-04-01",
    },
  });
}

function firstBoxer() {
  return store().addBoxer({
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
}

function runToTrainPhase() {
  const boxer = firstBoxer();
  const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
  store().acceptTutorial(mail.id);
  const intro = store().acknowledgeTutorialIntro();
  expect(intro.ok).toBe(true);
  if (!intro.ok) throw new Error("intro");
  store().finishEvent(intro.eventId, {
    outcome: "win",
    method: "decision",
    summary: "Victoria tutorial",
    punches: { player: 40, rival: 28 },
    knockdowns: { player: 1, rival: 0 },
    finishedAt: new Date().toISOString(),
  });
  expect(store().acknowledgeTutorialPostFight1().ok).toBe(true);
  return boxer;
}

function renderMail(id: string) {
  return render(
    <MemoryRouter initialEntries={[mailPath(id)]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/correo/:id" element={<MailDetailPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("Lote D — mails tutorial pelea", () => {
  beforeEach(() => seedGym());

  it("peleas tutorial no envían informe pelea ni comisión fight_report", () => {
    const boxer = runToTrainPhase();
    expect(
      store().mailbox.items.filter((m) => m.kind === "pelea"),
    ).toHaveLength(0);
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "tutorial" && m.payload.variant === "fight_report",
      ),
    ).toBe(false);

    const train = store().runTutorialTraining(remainingBasicMoves(["jab", "cross"]));
    expect(train.ok).toBe(true);
    if (!train.ok) return;
    store().finishEvent(train.nextEventId, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 2",
      punches: { player: 55, rival: 40 },
      knockdowns: { player: 0, rival: 1 },
      finishedAt: new Date().toISOString(),
    });

    expect(
      store().mailbox.items.filter((m) => m.kind === "pelea"),
    ).toHaveLength(0);
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "tutorial" && m.payload.variant === "fight_report",
      ),
    ).toBe(false);
    // Prize mail se envía al cerrar pelea 3 (tras sponsor + train2).
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "tutorial" && m.payload.variant === "prize",
      ),
    ).toBe(false);
    expect(store().tutorial.phase).toBe("sponsor_mail");
    expect(boxer.id).toBeTruthy();
  });
});

describe("Lote D — informe entrenamiento tutorial", () => {
  beforeEach(() => seedGym());

  it("incluye deltas resaltados y layout de stats/skills/combos", () => {
    const before = runToTrainPhase();
    const beforeBoxer = store().getBoxer(before.id)!;
    const train = store().runTutorialTraining();
    expect(train.ok).toBe(true);
    if (!train.ok) return;

    const trainMail = store().mailbox.items.find(
      (m) => m.kind === "tutorial" && m.payload.variant === "training_report",
    );
    expect(trainMail).toBeTruthy();
    if (!trainMail || trainMail.kind !== "tutorial") return;
    const training = trainMail.payload.training;
    expect(training).toBeTruthy();
    expect(training?.statDeltas.length).toBeGreaterThan(0);
    expect(training?.skillDeltas.length).toBeGreaterThan(0);
    expect(training?.grantedCombos.length).toBeGreaterThan(0);
    const agi = training?.statDeltas.find((d) => d.id === "agilidad");
    expect(agi?.from).toBe(beforeBoxer.agilidad);
    expect(agi?.to).toBe(
      beforeBoxer.agilidad + tutorialConfig.trainingPrimaryGain.agilidad,
    );

    renderMail(trainMail.id);
    expect(screen.getByTestId("tutorial-training-report")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-train-stats")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-train-skills")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-train-combos")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-train-stat-agilidad")).toHaveAttribute(
      "data-improved",
      "true",
    );
    expect(screen.getByTestId("tutorial-train-skill-hook")).toHaveAttribute(
      "data-improved",
      "true",
    );
  });
});
