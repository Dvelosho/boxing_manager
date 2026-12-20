import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CreateGymPage } from "../src/components/gym/CreateGymPage";
import { ProtectedRoute } from "../src/components/auth/ProtectedRoute";
import { useManagerStore } from "../src/stores/managerStore";

const authState = vi.hoisted(() => ({
  user: { uid: "uid-create", email: "a@b.c", displayName: "Mgr" } as {
    uid: string;
    email: string;
    displayName: string;
  } | null,
  loading: false,
  configured: true,
  error: null as string | null,
  loginEmail: vi.fn(),
  registerEmail: vi.fn(),
  loginGoogle: vi.fn(),
  logout: vi.fn(),
  clearError: vi.fn(),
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

function DemoFightStub() {
  const gym = useManagerStore((s) => s.gym);
  return (
    <div data-testid="demo-fight">
      Pelea previa · {gym?.name ?? "none"} · {gym?.city ?? ""} ·{" "}
      {gym?.country ?? ""}
    </div>
  );
}

function renderFlow(initial = "/gimnasio/nuevo") {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route element={<ProtectedRoute requireGym={false} />}>
          <Route path="/gimnasio/nuevo" element={<CreateGymPage />} />
        </Route>
        <Route element={<ProtectedRoute requireGym />}>
          <Route path="/onboarding/pelea" element={<DemoFightStub />} />
          <Route path="/" element={<div data-testid="home" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("CreateGymPage flow", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
    authState.user = { uid: "uid-create", email: "a@b.c", displayName: "Mgr" };
    authState.loading = false;
    authState.configured = true;
    useManagerStore.getState().loadForUid("uid-create");
  });

  it("crear gimnasio va a la pelea previa y guarda nombre, ciudad y país", async () => {
    const user = userEvent.setup();
    renderFlow();

    expect(
      screen.getByRole("heading", { name: /Tu primer gimnasio/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("gym-create-welcome")).toHaveTextContent(
      /país, región y ciudad/i,
    );
    expect(screen.getByTestId("tutorial-gym-popup")).toHaveTextContent(
      "Bienvenido a Mochero Boxing Manager, sigue los pasos para aprender lo básico del juego. ¡Buena suerte!",
    );
    expect(screen.getByTestId("tutorial-gym-tip")).toBeInTheDocument();
    await user.click(screen.getByTestId("tutorial-gym-popup-ok"));
    expect(screen.queryByTestId("gym-logo-composer")).toBeNull();
    expect(screen.getByTestId("gym-region")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nombre del gimnasio/i), "Ring Norte");
    await user.selectOptions(screen.getByTestId("gym-country"), "CL");
    await user.selectOptions(screen.getByTestId("gym-region"), "metropolitana");
    await user.selectOptions(screen.getByTestId("gym-city"), "santiago");
    await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

    await waitFor(() => {
      expect(screen.getByTestId("demo-fight")).toHaveTextContent("Ring Norte");
    });
    const gym = useManagerStore.getState().gym;
    expect(gym?.name).toBe("Ring Norte");
    expect(gym?.country).toBe("Chile");
    expect(gym?.city).toBe("Santiago");
    expect(gym?.countryId).toBe("CL");
    expect(gym?.cityId).toBe("santiago");
    expect(gym?.regionId).toBe("metropolitana");
    expect(gym?.region).toBe("Metropolitana de Santiago");
    expect(gym?.logo ?? null).toBeNull();
  });

  it("submit vacío muestra error visible (no validación HTML silenciosa)", async () => {
    const user = userEvent.setup();
    renderFlow();
    await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

    await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /nombre del gimnasio es obligatorio/i,
    );
    expect(screen.queryByTestId("demo-fight")).toBeNull();
    expect(useManagerStore.getState().gym).toBeNull();
  });

  it("si el store no tiene uid, hidrata desde auth y crea el gym", async () => {
    const user = userEvent.setup();
    useManagerStore.setState({ uid: null, hydrated: true, gym: null });
    renderFlow();
    await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

    await user.type(screen.getByLabelText(/Nombre del gimnasio/i), "Ring Sur");
    await user.selectOptions(screen.getByTestId("gym-country"), "CL");
    await user.selectOptions(screen.getByTestId("gym-region"), "valparaiso");
    await user.selectOptions(screen.getByTestId("gym-city"), "vina-del-mar");
    await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

    await waitFor(() => {
      expect(screen.getByTestId("demo-fight")).toHaveTextContent("Ring Sur");
    });
    expect(useManagerStore.getState().uid).toBe("uid-create");
    expect(useManagerStore.getState().gym?.name).toBe("Ring Sur");
    expect(useManagerStore.getState().gym?.city).toBe("Viña del Mar");
    expect(useManagerStore.getState().gym?.regionId).toBe("valparaiso");
  });

  it("Chile: se elige región y después la ciudad de esa región", async () => {
    const user = userEvent.setup();
    renderFlow();
    await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

    const region = screen.getByTestId("gym-region") as HTMLSelectElement;
    expect([...region.options].map((o) => o.value)).toContain("metropolitana");
    expect(region.value).toBe("metropolitana");

    const city = screen.getByTestId("gym-city") as HTMLSelectElement;
    const labels = [...city.options].map((o) => o.textContent);
    expect(labels).toContain("Santiago");
    expect(labels).not.toContain("Natales");

    await user.selectOptions(region, "magallanes");
    const magallanes = screen.getByTestId("gym-city") as HTMLSelectElement;
    expect([...magallanes.options].map((o) => o.textContent)).toContain(
      "Natales",
    );
  });

  it("otro país sin datos oficiales: se elige una ciudad de la lista mínima", async () => {
    const user = userEvent.setup();
    renderFlow();
    await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

    await user.type(screen.getByLabelText(/Nombre del gimnasio/i), "Ring Azteca");
    await user.selectOptions(screen.getByTestId("gym-country"), "MX");
    expect(screen.getByTestId("gym-region-text")).toBeInTheDocument();
    await user.type(screen.getByTestId("gym-region-text"), "Jalisco");
    await user.selectOptions(screen.getByTestId("gym-city"), "guadalajara");
    await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

    await waitFor(() => {
      expect(screen.getByTestId("demo-fight")).toHaveTextContent("Ring Azteca");
    });
    const gym = useManagerStore.getState().gym;
    expect(gym?.country).toBe("México");
    expect(gym?.city).toBe("Guadalajara");
    expect(gym?.region).toBe("Jalisco");
    expect(gym?.regionId).toBeNull();
  });

  it("localStorage bloqueado: crea gym en memoria y navega (no botón muerto)", async () => {
    const user = userEvent.setup();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });
    try {
      renderFlow();
      await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

      await user.type(screen.getByLabelText(/Nombre del gimnasio/i), "Ring Bloqueado");
      await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

      await waitFor(() => {
        expect(screen.getByTestId("demo-fight")).toHaveTextContent(
          "Ring Bloqueado",
        );
      });
      expect(useManagerStore.getState().gym?.logoUrl ?? null).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      setItem.mockRestore();
    }
  });

  it("si setGym retorna null muestra error y no navega", async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(useManagerStore.getState(), "setGym")
      .mockReturnValue(null);
    try {
      renderFlow();
      await user.click(screen.getByTestId("tutorial-gym-popup-ok"));

      await user.type(screen.getByLabelText(/Nombre del gimnasio/i), "Ring Fallido");
      await user.click(screen.getByRole("button", { name: /Crear gimnasio/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /No se pudo guardar el gimnasio/i,
      );
      expect(screen.queryByTestId("demo-fight")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
