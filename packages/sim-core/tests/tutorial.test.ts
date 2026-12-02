import { describe, expect, it } from "vitest";
import {
  ALL_STYLE_IDS,
  buildTutorialInviteMail,
  emptyTutorialState,
  fightDateForIndex,
  fightIndexOfEvent,
  normalizeTutorialState,
  rivalStyleWeakTo,
  specialEventIdForFight,
  TUTORIAL_STYLES,
  tournamentBonusAmount,
  tutorialConfig,
  tutorialPrizeNotes,
} from "../src/index.js";
import { getSpecialEvent } from "../src/career.js";
import { getStyleEntry } from "../src/catalog.js";

describe("tutorial config", () => {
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

  it("documenta premios fijos iguales gane o pierda + bonus de torneo", () => {
    expect(tutorialConfig.prizes.fight1).toBe(120);
    expect(tutorialConfig.prizes.fight2).toBe(150);
    expect(tutorialConfig.prizes.fight3).toBe(180);
    expect(tournamentBonusAmount()).toBe(400);
    expect(tutorialPrizeNotes().length).toBeGreaterThan(20);

    for (const index of [1, 2, 3] as const) {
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

  it("fechas de pelea respetan el gap de 2 días", () => {
    expect(fightDateForIndex("2026-03-01", 1)).toBe("2026-03-01");
    expect(fightDateForIndex("2026-03-01", 2)).toBe("2026-03-03");
    expect(fightDateForIndex("2026-03-01", 3)).toBe("2026-03-05");
  });

  it("mail de invitación y normalizeTutorialState", () => {
    const mail = buildTutorialInviteMail({
      gymId: "gym-1",
      boxerId: "boxer-1",
      date: "2026-03-01",
    });
    expect(mail.kind).toBe("tutorial");
    expect(mail.status).toBe("pendiente");
    expect(mail.payload.tournamentLabel).toBe(tutorialConfig.tournamentLabel);

    expect(normalizeTutorialState(null).status).toBe("inactive");
    const active = {
      ...emptyTutorialState(),
      status: "active" as const,
      phase: "fight1" as const,
      fightIds: ["e1", "e2", "e3"],
    };
    expect(fightIndexOfEvent(active, "e2")).toBe(2);
    expect(fightIndexOfEvent(active, "x")).toBeNull();
  });
});
