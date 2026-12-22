import { describe, expect, it } from "vitest";
import {
  ALL_STYLE_IDS,
  buildTutorialInfoMail,
  buildTutorialInviteMail,
  emptyTutorialState,
  fightDateForIndex,
  fightIndexOfEvent,
  isTutorialNavUnlocked,
  markRestCadenceTipShown,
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
  tutorialNavTarget,
  tutorialRouteAllowed,
  tutorialPrizeNotes,
  tutorialRestCadenceTipPending,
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

  it("define slots pelea 1 (2+1), pelea 2 (4+2), pelea 3 + copy de táctica", () => {
    expect(tutorialConfig.fight1ActiveOffenseSlots).toBe(4);
    expect(tutorialConfig.fight1ActiveDefenseSlots).toBe(1);
    expect(tutorialConfig.fight2ActiveSlots).toBe(4);
    expect(tutorialConfig.fight2ActiveDefenseSlots).toBe(2);
    expect(tutorialConfig.fight3ActiveSlots).toBe(4);
    expect(tutorialConfig.fight3ActiveDefenseSlots).toBe(2);
    expect(tutorialConfig.forceTrainMove).toBe("footwork_out");
    expect(tutorialConfig.specialEventIds.fight3).toBe("tutorial_pelea_3");
    expect(tutorialConfig.copy.unlockLaterHint).toMatch(/desbloquea/i);
    expect(tutorialConfig.copy.tacticRpsExplain).toMatch(/ofensiva/i);
    expect(tutorialConfig.copy.tacticLockedHint).toMatch(/defensiva/i);
    expect(tutorialConfig.copy.gymCreateTip.length).toBeGreaterThan(10);
    expect(tutorialConfig.copy.boxerCreateTip).toBe(
      "Reparte tus puntos para mejorar Fuerza, Agilidad y Vitalidad.",
    );
    expect(tutorialConfig.copy.mailStepTip.length).toBeGreaterThan(10);
    expect(tutorialConfig.copy.fight1PrepIntro).toMatch(/táctica/i);
    expect(tutorialConfig.copy.fight1PrepIntro).toMatch(/se decide por la táctica/i);
    expect(tutorialConfig.copy.fight1PrepIntro).toMatch(/sube el % de victoria/i);
    expect(tutorialConfig.copy.fight2PrepIntro).toMatch(/defensiva/i);
    expect(tutorialConfig.copy.fight2PrepIntro).toMatch(/guardia/i);
    expect(tutorialConfig.copy.fight2RivalPlanHint).toMatch(/ofensiva/i);
    expect(tutorialConfig.copy.fight2PrepIntro).toMatch(/sube el % de victoria/i);
    expect(tutorialConfig.copy.fight3PrepIntro).toMatch(/sube el % de victoria/i);
    expect(tutorialConfig.copy.fight3PrepIntro).not.toMatch(/táctica ofensiva en esos rounds/i);
    expect(tutorialConfig.copy.dayChangeBody).toMatch(/pelea/i);
    expect(tutorialConfig.copy.completeTitle.length).toBeGreaterThan(5);
    expect(tutorialConfig.copy.completeBody.length).toBeGreaterThan(20);
  });

  it("normalizeTutorialState desbloquea phase done atascada", () => {
    const stuck = normalizeTutorialState({
      ...emptyTutorialState(),
      status: "active",
      phase: "done",
      nutritionLocked: true,
    });
    expect(stuck.status).toBe("completed");
    expect(stuck.nutritionLocked).toBe(false);
  });

  it("tip de descanso: pendiente en train1, una sola vez y sin bloquear", () => {
    expect(tutorialConfig.copy.restCadenceTip).toMatch(/descansa/i);
    expect(tutorialConfig.copy.restCadenceTip).toMatch(/fatiga/i);
    const base = {
      ...emptyTutorialState(),
      status: "active" as const,
      phase: "train1" as const,
    };
    expect(tutorialRestCadenceTipPending(base)).toBe(true);
    const marked = markRestCadenceTipShown(base);
    expect(marked.restCadenceTipShown).toBe(true);
    expect(tutorialRestCadenceTipPending(marked)).toBe(false);
    expect(markRestCadenceTipShown(marked)).toBe(marked);
    expect(
      tutorialRestCadenceTipPending({
        ...base,
        phase: "fight2",
      }),
    ).toBe(false);
  });

  it("copy en español neutro (sin voseo)", () => {
    const voseo =
      /\b(tenés|podés|elegí|repartí|tocá|abrí|querés|sabés|mirá|andá|vení|hacé|usá|armá)\b/i;
    const all = JSON.stringify(tutorialConfig);
    expect(all).not.toMatch(voseo);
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
      "Social",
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
      "/social",
      "/configuracion",
    ]);
    // Fights are entered only via Social → categoría → Eventos (no free-fight entry).
    expect(items.some((i) => i.to.startsWith("/evento"))).toBe(false);
    const socialItem = items.find((i) => i.to === "/social")!;
    expect(socialItem.unlockWhen).toBe("never");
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
    // Boxeadores stays open post-create but only opens the tutorial boxer's profile.
    const boxersItem = items.find((i) => i.to === "/boxeadores")!;
    expect(boxersItem.unlockWhen).toBe("profile");
    expect(isTutorialNavUnlocked(offered, boxersItem.unlockWhen)).toBe(true);
    expect(tutorialNavTarget({ ...offered, boxerId: "b1" }, boxersItem)).toBe(
      "/boxeadores/b1/perfil",
    );
    expect(tutorialNavTarget(inactive, boxersItem)).toBe("/boxeadores");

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

    const fight2 = { ...fight1, phase: "fight2" as const };
    expect(isTutorialNavUnlocked(fight2, "train")).toBe(false);
  });
});

describe("tutorialRouteAllowed", () => {
  const base = {
    ...emptyTutorialState(),
    status: "active" as const,
    boxerId: "b1",
    fightIds: ["ev1"],
  };

  it("solo deja Inicio, Correo, el perfil del boxeador y lo que pide el paso", () => {
    const fight1 = { ...base, phase: "fight1" as const };
    expect(tutorialRouteAllowed(fight1, "/")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/correo")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/correo/m1")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/boxeadores/b1/perfil")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/boxeadores/b1")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/evento/ev1/prep")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/evento/ev1/resultado")).toBe(true);

    expect(tutorialRouteAllowed(fight1, "/boxeadores")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/boxeadores?tab=eventos")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/boxeadores/otro/perfil")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/evento/otro/prep")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/entrenamiento")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/finanzas")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/tienda")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/ojeador")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/patrocinadores")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/social")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/social/categoria/welter/eventos")).toBe(
      true,
    );
    expect(tutorialRouteAllowed(fight1, "/social/categoria/welter")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/eventos/mios")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/torneo/tutorial-novatos")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/torneo/otro")).toBe(false);
    expect(tutorialRouteAllowed(fight1, "/configuracion")).toBe(true);
    expect(tutorialRouteAllowed(fight1, "/aviso-privacidad")).toBe(true);
  });

  it("entrenamiento tras pelea 1 y tras sponsor (train2)", () => {
    for (const phase of ["post_fight1", "train1", "train2"] as const) {
      expect(
        tutorialRouteAllowed({ ...base, phase }, "/entrenamiento?tutorial=1"),
      ).toBe(true);
    }
    for (const phase of ["manager_talk", "fight2", "fight3", "calendar_discover", "sponsor_mail"] as const) {
      expect(tutorialRouteAllowed({ ...base, phase }, "/entrenamiento")).toBe(false);
    }
  });

  it("offered permite la pantalla post-creación y el perfil", () => {
    const offered = { ...base, status: "offered" as const, phase: "offered" as const, fightIds: [] };
    expect(tutorialRouteAllowed(offered, "/boxeadores/nuevo?primer=1")).toBe(true);
    expect(
      tutorialRouteAllowed(offered, "/social/categoria/welter/eventos"),
    ).toBe(true);
    expect(tutorialRouteAllowed(offered, "/boxeadores/b1/perfil")).toBe(true);
    expect(tutorialRouteAllowed({ ...base, phase: "fight1" as const }, "/boxeadores/nuevo")).toBe(false);
  });

  it("partidas fuera del tutorial o con datos viejos no quedan trabadas", () => {
    expect(tutorialRouteAllowed(emptyTutorialState(), "/tienda")).toBe(true);
    expect(tutorialRouteAllowed({ ...base, status: "completed" as const, phase: "done" as const }, "/tienda")).toBe(true);
    expect(tutorialRouteAllowed({ ...base, status: "skipped" as const }, "/tienda")).toBe(true);
    // Stale save: still "active" but already at the end.
    expect(tutorialRouteAllowed({ ...base, phase: "done" as const }, "/tienda")).toBe(true);
    expect(isTutorialNavUnlocked({ ...base, phase: "done" as const }, "never")).toBe(true);
    // No linked boxer: roster stays reachable.
    expect(tutorialRouteAllowed({ ...base, phase: "fight1" as const, boxerId: null }, "/boxeadores")).toBe(true);
  });
});

describe("tutorialTrainingPending", () => {
  it("entrenar toca desde post_fight1, train1 y train2", () => {
    const base = { ...emptyTutorialState(), status: "active" as const };
    expect(tutorialTrainingPending({ ...base, phase: "post_fight1" })).toBe(true);
    expect(tutorialTrainingPending({ ...base, phase: "train1" })).toBe(true);
    expect(tutorialTrainingPending({ ...base, phase: "train2" })).toBe(true);
    expect(tutorialTrainingPending({ ...base, phase: "fight1" })).toBe(false);
    expect(tutorialTrainingPending({ ...base, phase: "fight2" })).toBe(false);
    expect(tutorialTrainingPending({ ...base, phase: "fight3" })).toBe(false);
    expect(
      tutorialTrainingPending({ ...base, status: "skipped", phase: "train1" }),
    ).toBe(false);
  });
});

describe("specialEventIdForFight", () => {
  it("mapea pelea 1–3 a special ids", () => {
    expect(specialEventIdForFight(1)).toBe("tutorial_pelea_1");
    expect(specialEventIdForFight(2)).toBe("tutorial_pelea_2");
    expect(specialEventIdForFight(3)).toBe("tutorial_pelea_3");
    expect(getSpecialEvent("tutorial_pelea_3")).toBeTruthy();
  });
});
