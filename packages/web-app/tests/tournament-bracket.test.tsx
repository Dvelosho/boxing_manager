import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { TournamentInstance } from "@boxing-manager/sim-core/events";
import { TournamentBracketView } from "../src/components/event/TournamentBracketView";

const sample: TournamentInstance = {
  id: "t1",
  configId: "evento_diario",
  status: "in_progress",
  openedOn: "2026-04-10",
  registrationDeadline: "2026-04-10",
  entrants: [
    { boxerId: "a", isNpc: false, enrolledOn: "2026-04-10", feePaid: 0, status: "active" },
    { boxerId: "b", isNpc: true, enrolledOn: "2026-04-10", feePaid: 0, status: "active" },
    { boxerId: "c", isNpc: true, enrolledOn: "2026-04-10", feePaid: 0, status: "eliminated" },
    { boxerId: "d", isNpc: true, enrolledOn: "2026-04-10", feePaid: 0, status: "active" },
  ],
  matches: [
    {
      id: "t1-r0-s0",
      roundIndex: 0,
      slot: 0,
      date: "2026-04-10",
      boxerAId: "a",
      boxerBId: "b",
      status: "scheduled",
    },
    {
      id: "t1-r0-s1",
      roundIndex: 0,
      slot: 1,
      date: "2026-04-10",
      boxerAId: "c",
      boxerBId: "d",
      status: "done",
      winnerId: "d",
    },
    {
      id: "t1-r1-s0",
      roundIndex: 1,
      slot: 0,
      date: "2026-04-10",
      boxerAId: null,
      boxerBId: "d",
      status: "pending",
    },
  ],
};

describe("TournamentBracketView", () => {
  it("renderiza llaves con caras y hueco de campeón", () => {
    const fighters = new Map([
      ["a", { id: "a", name: "Ana" }],
      ["b", { id: "b", name: "Bruno", isNpc: true }],
      ["c", { id: "c", name: "Ciro", isNpc: true }],
      ["d", { id: "d", name: "Dina", isNpc: true }],
    ]);
    render(
      <TournamentBracketView
        tournament={sample}
        fighters={fighters}
        title="Velada diaria"
      />,
    );
    expect(screen.getByTestId("tournament-bracket")).toBeTruthy();
    expect(screen.getByTestId("bracket-trophy")).toBeTruthy();
    expect(screen.getByTestId("bracket-champion")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Velada diaria")).toBeTruthy();
  });
});
