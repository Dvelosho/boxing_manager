import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OnboardingPrepPage } from "../src/components/onboarding/OnboardingPrepPage";
import { GymLogoPage } from "../src/components/gym/GymLogoPage";
import { ProtectedRoute } from "../src/components/auth/ProtectedRoute";
import { useManagerStore } from "../src/stores/managerStore";
import { usePreparationStore } from "../src/stores/preparationStore";
import {
  ONBOARDING_EVENT_ID,
  ONBOARDING_PLAYER_ID,
} from "../src/data/onboarding";

const authState = vi.hoisted(() => ({
  user: { uid: "uid-onboard", email: "a@b.c", displayName: "Mgr" } as {
    uid: string;
    email: string;
    displayName: string;
  } | null,
  loading: false,
  configured: true,
}));

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => authState,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("../src/lib/firebase", () => ({
  isFirebaseConfigured: () => true,
  getFirebaseAuth: () => ({}),
  getFirebaseApp: () => ({}),
  googleProvider: {},
}));

function seedGym() {
  localStorage.clear();
  useManagerStore.getState().clear();
  usePreparationStore.getState().reset();
  useManagerStore.getState().loadForUid("uid-onboard");
  useManagerStore.getState().setGym({
    name: "Ring Demo",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
  });
}

describe("onboarding demo fight", () => {
  beforeEach(() => {
    seedGym();
  });

  it("crea boxeadores temporales fuera del plantel", () => {
    const store = useManagerStore.getState();
    expect(store.getEvent(ONBOARDING_EVENT_ID)?.status).toBe("prep");
    expect(store.getBoxer(ONBOARDING_PLAYER_ID)?.isOnboardingDemo).toBe(true);
    expect(store.roster()).toHaveLength(0);
    expect(store.freeBoxerUsed()).toBe(false);
    expect(store.rosterFull()).toBe(false);
  });

  it("deja cambiar movimientos y confirma sin un plan obligatorio", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/onboarding/pelea"]}>
        <Routes>
          <Route path="/onboarding/pelea" element={<OnboardingPrepPage />} />
          <Route
            path="/onboarding/pelea/combate"
            element={<div data-testid="demo-combat" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("prep-orders-popup")).toHaveTextContent(
      /movimientos que ya tienes desbloqueados/i,
    );
    await user.click(screen.getByTestId("prep-orders-ok"));
    expect(screen.queryByTestId("slot-locked-offense-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("offense-percent-sliders")).toBeInTheDocument();
    expect(screen.queryByTestId("defense-percent-sliders")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("offense-slot-1"));
    expect(screen.getByTestId("pick-jab_body")).toBeInTheDocument();
    await user.click(screen.getByTestId("pick-jab_body"));
    expect(screen.getByTestId("offense-slot-1")).toHaveTextContent(/jab/i);
    expect(screen.getByTestId("prep-confirm")).not.toBeDisabled();

    await user.click(screen.getByTestId("prep-confirm"));
    expect(await screen.findByTestId("demo-combat")).toBeInTheDocument();
    const event = useManagerStore.getState().getEvent(ONBOARDING_EVENT_ID);
    expect(event?.status).toBe("fight");
    expect(event?.rounds).toBe(2);
  });
});

describe("first-run skips gym logo", () => {
  beforeEach(() => {
    seedGym();
    useManagerStore.getState().finishOnboardingFight({
      outcome: "loss",
      method: "decision",
      summary: "Derrota de preparación",
      finishedAt: new Date().toISOString(),
    });
    window.localStorage.setItem("bm.introSeen.uid-onboard", "1");
  });

  it("después de la pelea previa va al primer boxeador", async () => {
    render(
      <MemoryRouter initialEntries={["/gimnasio/logo"]}>
        <Routes>
          <Route element={<ProtectedRoute requireGym />}>
            <Route path="/gimnasio/logo" element={<GymLogoPage />} />
            <Route
              path="/boxeadores/nuevo"
              element={<div data-testid="first-boxer" />}
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("first-boxer")).toBeInTheDocument();
    expect(screen.queryByTestId("gym-logo-composer")).not.toBeInTheDocument();
    expect(useManagerStore.getState().onboarding.logoDone).toBe(true);
    expect(useManagerStore.getState().gym?.logo ?? null).toBeNull();
  });
});
