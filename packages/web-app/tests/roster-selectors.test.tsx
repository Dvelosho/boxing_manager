import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { useManagerStore } from "../src/stores/managerStore";
import { useRoster, useRosterSize } from "../src/hooks/useRoster";

type RenderBag = { __renders?: Record<string, number> };

function rendersOf(label: string): number {
  return (window as unknown as RenderBag).__renders?.[label] ?? 0;
}

function StableRosterCounter({ label }: { label: string }) {
  const renders = useRef(0);
  renders.current += 1;
  const roster = useRoster();
  const size = useRosterSize();

  useEffect(() => {
    const bag = window as unknown as RenderBag;
    bag.__renders = { ...(bag.__renders ?? {}), [label]: renders.current };
  });

  return (
    <div data-testid={label}>
      {roster.length}:{size}
    </div>
  );
}

function LegacyRosterCounter({ label }: { label: string }) {
  const renders = useRef(0);
  renders.current += 1;
  const roster = useManagerStore((s) => s.roster());

  useEffect(() => {
    const bag = window as unknown as RenderBag;
    bag.__renders = { ...(bag.__renders ?? {}), [label]: renders.current };
  });

  return <div data-testid={label}>{roster.length}</div>;
}

describe("roster selectors (Lote D)", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-roster-sel");
    delete (window as unknown as RenderBag).__renders;
  });

  it("useRoster no re-renderiza cuando cambia estado ajeno a boxers", () => {
    render(<StableRosterCounter label="stable" />);
    expect(screen.getByTestId("stable").textContent).toMatch(/^\d+:\d+$/);
    const before = rendersOf("stable");

    act(() => {
      useManagerStore.setState({ gameDate: "2099-01-02" });
    });

    expect(rendersOf("stable")).toBe(before);
  });

  it("selector legacy roster() sí re-renderiza con estado ajeno", () => {
    render(<LegacyRosterCounter label="legacy" />);
    const before = rendersOf("legacy");

    act(() => {
      useManagerStore.setState({ gameDate: "2099-01-03" });
    });

    expect(rendersOf("legacy")).toBeGreaterThan(before);
  });
});
