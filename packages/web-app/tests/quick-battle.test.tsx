import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { HomePage } from "../src/components/home/HomePage";
import { QuickBattleLobbyPage } from "../src/components/quickBattle/QuickBattleLobbyPage";
import { useManagerStore } from "../src/stores/managerStore";

vi.mock("../src/lib/quickBattleCloud", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/quickBattleCloud")>(
    "../src/lib/quickBattleCloud",
  );
  return {
    ...actual,
    quickBattleEnabled: () => false,
  };
});

function seedCareer() {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-quick");
  useManagerStore.getState().setGym({
    name: "Ring Rapido",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
  });
  useManagerStore.getState().skipTutorial();
  useManagerStore.getState().addBoxer({
    name: "Luis",
    nickname: "Rayo",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta"],
    skills: { jab: 20 },
    age: 22,
  });
  useManagerStore.getState().skipTutorial();
}

describe("batalla rápida", () => {
  beforeEach(() => {
    seedCareer();
  });

  it("muestra el botón en Inicio cuando ya hay boxeador", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("home-quick-battle")).toHaveAttribute(
      "href",
      "/batalla-rapida",
    );
  });

  it("el lobby avisa si no hay nube", () => {
    render(
      <MemoryRouter>
        <QuickBattleLobbyPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("quick-battle-offline")).toBeInTheDocument();
  });
});
