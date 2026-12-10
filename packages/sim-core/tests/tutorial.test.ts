import { describe, expect, it } from "vitest";
import {
  ALL_STYLE_IDS,
  buildTutorialInfoMail,
  buildTutorialInviteMail,
  emptyTutorialState,
  fightDateForIndex,
  fightIndexOfEvent,
  isTutorialNavUnlocked,
  normalizeTutorialState,
  remainingBasicMoves,
  rivalStyleWeakTo,
  specialEventIdForFight,
  TUTORIAL_GUARDS,
  TUTORIAL_STANCES,
  TUTORIAL_STYLES,
  tournamentBonusAmount,
  tutorialConfig,
  tutorialNavItems,
  tutorialPrizeNotes,
  tutorialTrainingPending,
} from "../src/index.js";
import { getSpecialEvent } from "../src/career.js";
import { getStyleEntry } from "../src/catalog.js";

describe("tutorial config v2", () => {
  it("ofrece ≥4 estilos sin contragolpeador / contraataque", () => {
    expect(TUTORIAL_STYLES.length).toBeGreaterThanOrEqual(4);
    expect(TUTORIAL_STYLES).not.toContain("contragolpeador");
    expect(TUTORIAL_STYLES).not.toContain("contraataque");
    expect(TUTORIAL_STYLES).toContain("movil");
    for (const id of TUTORIAL_STYLES) {
      expect(getStyleEntry(id)).toBeDefined();
      expect(ALL_STYLE_IDS).toContain(id);
    }
  });

  it("expone 4 guardias y 2 posturas de UI", () => {
    expect(TUTORIAL_GUARDS).toEqual([
      "alta",
      "philly_shell",
      "peek_a_boo",
      "cruzada",
    ]);
    expect(TUTORIAL_STANCES).toEqual(["orthodox", "southpaw"]);
    expect(tutorialConfig.defaultGuard).toBe("alta");
    expect(tutorialConfig.defaultStance).toBe("orthodox");
    expect(tutorialConfig.defaultTactic).toBe("defensiva");
  });

  it("define slots pelea 1 (2+1) y pelea 2 (4+2) + copy de táctica", () => {
    expect(tutorialConfig.fight1ActiveOffenseSlots).toBe(2);
    expect(tutorialConfig.fight1ActiveDefenseSlots).toBe(1);
    expect(tutorialConfig.fight2ActiveSlots).toBe(4);
    expect(tutorialConfig.fight2ActiveDefenseSlots).toBe(2);
    expect(tutorialConfig.copy.unlockLaterHint).toMatch(/desbloquea/i);
    expect(tutorialConfig.copy.tacticRpsExplain).toMatch(/ofensiva/i);
    expect(tutorialConfig.copy.tacticLockedHint).toMatch(/defensiva/i);
    expect(tutorialConfig.copy.gymCreateTip.length).toBeGreaterThan(10);
    expect(tutorialConfig.copy.boxerCreateTip.length).toBeGreaterThan(10);
    expect(tutorialConfig.copy.mailStepTip.length).toBeGreaterThan(10);
  });

  it("documenta premios fijos iguales gane o pierda + bonus", () => {
    expect(tutorialConfig.prizes.fight1).toBe(120);
    expect(tutorialConfig.prizes.fight2).toBe(180);
    expect(tournamentBonusAmount()).toBe(400);
    expect(tutorialPrizeNotes().length).toBeGreaterThan(20);

    for (const index of [1, 2] as const) {
      const id = specialEventIdForFight(index);
      const ev = getSpecialEvent(id);
      expect(ev).toBeDefined();
      expect(ev!.fixedPrize).toBe(ev!.loserPrize);
    }
  });

  it("rivalStyleWeakTo sigue el ciclo fuego/planta", () => {
    expect(rivalStyleWeakTo("estilista")).toBe("fajador");
    expect(rivalStyleWeakTo("fajador")).toBe("movil");
    expect(rivalStyleWeakTo("movil")).toBe("presionador");
    expect(rivalStyleWeakTo("presionador")).toBe("estilista");
  });

  it("fechas de pelea comparten el gameDate congelado (burbuja)", () => {
    expect(fightDateForIndex("2026-03-01", 1)).toBe("2026-03-01");
    expect(fightDateForIndex("2026-03-01", 2)).toBe("2026-03-01");
  });

  it("remainingBasicMoves y mail de invitación", () => {
    expect(remainingBasicMoves(["jab", "cross"])).toEqual(["hook", "uppercut"]);
    const mail = buildTutorialInviteMail({
      gymId: "gym-1",
      boxerId: "boxer-1",
      date: "2026-03-01",
    });
    expect(mail.kind).toBe("tutorial");
    expect(mail.status).toBe("pendiente");
    expect(mail.payload.variant).toBe("intro");
    expect(mail.payload.tournamentLabel).toBe(tutorialConfig.tournamentLabel);

    const train = buildTutorialInfoMail({
      gymId: "gym-1",
      boxerId: "boxer-1",
      date: "2026-03-01",
      variant: "training_report",
      subject: tutorialConfig.copy.trainingReportSubject,
      body: tutorialConfig.copy.trainingReportBody,
      training: {
        boxerName: "Nico",
        statDeltas: [{ id: "agilidad", from: 55, to: 57 }],
        skillDeltas: [{ id: "hook", from: 0, to: 30 }],
        grantedCombos: ["jab_cross"],
      },
    });
    expect(train.payload.variant).toBe("training_report");
    expect(train.payload.training?.statDeltas[0]?.to).toBe(57);

    expect(normalizeTutorialState(null).status).toBe("inactive");
    const active = {
      ...emptyTutorialState(),
      status: "active" as const,
      phase: "fight1" as const,
      fightIds: ["e1", "e2"],
    };
    expect(fightIndexOfEvent(active, "e2")).toBe(2);
    expect(fightIndexOfEvent(active, "x")).toBeNull();
    expect(normalizeTutorialState({ ...active, phase: "intro" }).phase).toBe(
      "manager_talk",
    );
  });

  it("firstBoxer fijo welter 20/175", () => {
    expect(tutorialConfig.firstBoxer).toEqual({
      age: 20,
      heightCm: 175,
      weightClass: "welter",
    });
  });

  it("menú lateral unificado lista todas las secciones con locks", () => {
    const items = tutorialNavItems();
    expect(items.map((i) => i.label)).toEqual([
      "Inicio",
      "Correo",
      "Boxeadores",
      "Entrenamiento",
      "Finanzas",
      "Tienda",
      "Ojeador",
      "Patrocinadores",
      "Configuración",
    ]);
    expect(items.map((i) => i.to)).toEqual([
      "/",
      "/correo",
      "/boxeadores",
      "/entrenamiento",
      "/finanzas",
      "/tienda",
      "/ojeador",
      "/patrocinadores",
      "/configuracion",
    ]);
    // Fights are entered only via Boxeadores → Eventos (no free-fight entry).
    expect(items.some((i) => i.to.startsWith("/evento"))).toBe(false);
    const settingsItem = items.find((i) => i.to === "/configuracion")!;
    expect(settingsItem.unlockWhen).toBe("always");

    const inactive = emptyTutorialState();
    for (const item of items) {
      expect(isTutorialNavUnlocked(inactive, item.unlockWhen)).toBe(true);
    }

    const offered = {
      ...emptyTutorialState(),
      status: "offered" as const,
      phase: "offered" as const,
    };
    expect(isTutorialNavUnlocked(offered, "always")).toBe(true);
    expect(isTutorialNavUnlocked(offered, "after_mail")).toBe(false);
    expect(isTutorialNavUnlocked(offered, "train")).toBe(false);
    expect(isTutorialNavUnlocked(offered, "never")).toBe(false);
    // Boxeadores uses unlockWhen "always" so it stays open post-create.
    const boxersItem = items.find((i) => i.to === "/boxeadores")!;
    expect(boxersItem.unlockWhen).toBe("always");
    expect(isTutorialNavUnlocked(offered, boxersItem.unlockWhen)).toBe(true);

    const train1 = {
      ...emptyTutorialState(),
      status: "active" as const,
      phase: "train1" as const,
    };
    expect(isTutorialNavUnlocked(train1, "after_mail")).toBe(true);
    expect(isTutorialNavUnlocked(train1, "train")).toBe(true);
    expect(isTutorialNavUnlocked(train1, "never")).toBe(false);

    const fight1 = {
      ...emptyTutorialState(),
      status: "active" as const,
      phase: "fight1" as const,
    };
    expect(isTutorialNavUnlocked(fight1, "after_mail")).toBe(true);
    expect(isTutorialNavUnlocked(fight1, "train")).toBe(false);
  });
});

describe("tutorialTrainingPending", () => {
  it("entrenar toca desde post_fight1 y train1 (con o sin charla)", () => {
    const base = { ...emptyTutorialState(), status: "active" as const };
    expect(tutorialTrainingPending({ ...base, phase: "post_fight1" })).toBe(true);
    expect(tutorialTrainingPending({ ...base, phase: "train1" })).toBe(true);
    expect(tutorialTrainingPending({ ...base, phase: "fight1" })).toBe(false);
    expect(tutorialTrainingPending({ ...base, phase: "fight2" })).toBe(false);
    expect(
      tutorialTrainingPending({ ...base, status: "skipped", phase: "train1" }),
    ).toBe(false);
  });
});
