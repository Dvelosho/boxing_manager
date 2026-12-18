import { describe, expect, it } from "vitest";
import {
  careerEventPhase,
  dailyEventPhase,
  dailyLobbyPathFromTournamentId,
  formatCountdown,
  lobbyOpensHm,
  secondsUntilHm,
} from "../src/data/eventFlow";
import { sanitizeChatText } from "../src/lib/lobbyChat";

describe("eventFlow lobby windows", () => {
  it("abre el lobby una hora antes", () => {
    expect(lobbyOpensHm("21:00")).toBe("20:00");
    expect(lobbyOpensHm("22:00")).toBe("21:00");
  });

  it("carrera: ficha, lobby y pelea según el reloj del juego", () => {
    const event = { date: "2026-03-02", time: "21:00" };
    expect(careerEventPhase(event, "2026-03-01", "22:00")).toBe("detail");
    expect(careerEventPhase(event, "2026-03-02", "19:59")).toBe("detail");
    expect(careerEventPhase(event, "2026-03-02", "20:00")).toBe("lobby");
    expect(careerEventPhase(event, "2026-03-02", "21:00")).toBe("live");
  });

  it("velada: lobby desde el cierre 20:00 hasta las 22:00 hora Chile", () => {
    expect(
      dailyEventPhase({
        dayKey: "2026-12-18",
        serverDate: "2026-12-18",
        serverHm: "19:59",
      }),
    ).toBe("detail");
    expect(
      dailyEventPhase({
        dayKey: "2026-12-18",
        serverDate: "2026-12-18",
        serverHm: "20:00",
      }),
    ).toBe("lobby");
    expect(
      dailyEventPhase({
        dayKey: "2026-12-18",
        serverDate: "2026-12-18",
        serverHm: "22:00",
      }),
    ).toBe("live");
  });

  it("arma la ruta del lobby desde el id daily-", () => {
    expect(dailyLobbyPathFromTournamentId("daily-2026-12-18-welter_10")).toBe(
      "/velada/2026-12-18/welter_10/lobby",
    );
  });

  it("formatea la cuenta atrás", () => {
    expect(formatCountdown(75)).toBe("01:15");
    expect(formatCountdown(3661)).toBe("1:01:01");
    expect(secondsUntilHm("21:30", "22:00", 10)).toBe(29 * 60 + 50);
  });

  it("recorta el chat del lobby", () => {
    expect(sanitizeChatText("  hola   rival  ")).toBe("hola rival");
    expect(sanitizeChatText("x".repeat(250)).length).toBe(200);
  });
});
