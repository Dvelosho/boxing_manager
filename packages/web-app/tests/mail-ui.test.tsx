import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { discountAmount, sessionCost } from "@boxing-manager/sim-core/training";
import { AppShell } from "../src/components/layout/AppShell";
import { MailPage } from "../src/components/mail/MailPage";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { SponsorsPage } from "../src/components/sponsors/SponsorsPage";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { TrainersSection } from "../src/components/gym/TrainersSection";
import { mailPath } from "../src/data/mailLabels";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";
import { mailOffer } from "./helpers/sponsors";
import { openSlot } from "./helpers/training";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u1", email: "t@t.com" }, logout: vi.fn() }),
}));

const START = "2026-03-02";
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));
const store = () => useManagerStore.getState();
const trainingLines = () => {
  const g = store().gymState;
  return [...g.ledger, ...g.reports.flatMap((r) => r.lines)].filter(
    (l) => l.kind === "entrenamiento",
  );
};

function seed(cash = 1000) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-mail-ui");
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...store().gymState,
      cash,
      weekBalanceStart: cash,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
  return store().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass: "Ligero",
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/correo" element={<MailPage />} />
          <Route path="/correo/:id" element={<MailDetailPage />} />
          <Route path="/patrocinadores" element={<SponsorsPage />} />
          <Route path="/entrenamiento" element={<TrainingPage />} />
          <Route path="/entrenadores" element={<TrainersSection />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("Entrenamiento: orden y confirmación", () => {
  it("la caja y la popularidad van justo debajo de la fecha del juego", () => {
    const b = seed();
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    const calendar = screen.getByTestId("career-calendar");
    expect(calendar.nextElementSibling).toBe(screen.getByTestId("train-economy"));
    expect(screen.getByTestId("train-economy")).toHaveTextContent(/Caja del manager/);
    expect(screen.getByTestId("train-economy")).toHaveTextContent(/Popularidad de Sofía Vega/);
  });

  it("Guardar pide confirmación con el costo desglosado y Cancelar no cambia nada", async () => {
    const user = userEvent.setup();
    const b = seed();
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await openSlot(user, 1, "movimientos");
    await user.click(screen.getByTestId("session-sparring"));
    await user.click(screen.getByTestId("target-general"));
    await openSlot(user, 2, "stats");
    await user.click(screen.getByTestId("session-pesas"));
    await user.click(screen.getByTestId("confirm-training"));

    const dialog = screen.getByTestId("training-confirm");
    const sparring = sessionCost({ type: "sparring" });
    const pesas = sessionCost({ type: "pesas" });
    expect(within(dialog).getByTestId("confirm-line-sparring")).toHaveTextContent(`$${sparring}`);
    expect(within(dialog).getByTestId("confirm-line-pesas")).toHaveTextContent(`$${pesas}`);
    expect(within(dialog).getByTestId("confirm-total")).toHaveTextContent(`$${sparring + pesas}`);
    expect(within(dialog).queryByTestId("confirm-discount")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("confirm-training-cancel"));
    expect(screen.queryByTestId("training-confirm")).not.toBeInTheDocument();
    expect(store().gameDate).toBe(START);
    expect(store().gymState.cash).toBe(1000);
    expect(screen.getByTestId("train-slot-1")).toHaveTextContent(/Sparring/i);
  });

  it("con solo sesiones gratis la confirmación dice Gratis", async () => {
    const user = userEvent.setup();
    const b = seed();
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await openSlot(user, 1, "stats");
    await user.click(screen.getByTestId("session-cuerda"));
    await user.click(screen.getByTestId("confirm-training"));
    expect(screen.getByTestId("confirm-total")).toHaveTextContent("Gratis");
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-summary")).toBeInTheDocument();
    // Plan de 2 días: el cierre semanal (7) aún no cae.
    expect(store().gymState.reports).toHaveLength(0);
    expect(trainingLines()).toEqual([]);
  });

  it("un sponsor de entrenamiento descuenta su parte y se ve en la confirmación y el resumen", async () => {
    const user = userEvent.setup();
    const b = seed();
    store().answerOffer(mailOffer("energetica_real", b).id, true);
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await openSlot(user, 1, "movimientos");
    expect(screen.getByTestId("session-sparring-sponsor")).toHaveTextContent(
      /Energética Real paga 50%/,
    );
    await user.click(screen.getByTestId("session-sparring"));
    await user.click(screen.getByTestId("target-general"));
    await user.click(screen.getByTestId("confirm-training"));
    const price = sessionCost({ type: "sparring" });
    const covered = discountAmount(price, 0.5);
    expect(screen.getByTestId("confirm-discount")).toHaveTextContent(
      `Energética Real paga el 50%−$${covered}`,
    );
    expect(screen.getByTestId("confirm-total")).toHaveTextContent(`$${price - covered}`);
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-sponsor")).toHaveTextContent(
      `Energética Real pagó $${covered}`,
    );
    const [line] = trainingLines();
    if (!line) throw new Error("sin cargo de entrenamiento");
    expect(Math.abs(line.amount)).toBe(price - covered);
    expect(line.label).toMatch(/Energética Real cubre 50%/);
  });

  it("advierte si una oferta del correo vence durante el plan", async () => {
    const user = userEvent.setup();
    const b = seed();
    mailOffer("kiosco_don_lalo", b);
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    // Programar mañana: la oferta vence antes de que se aplique ese día.
    await user.click(screen.getByTestId("train-cal-2026-03-03"));
    await openSlot(user, 1, "stats");
    await user.click(screen.getByTestId("session-cuerda"));
    await user.click(screen.getByTestId("confirm-training"));
    expect(screen.getByTestId("confirm-expiring")).toHaveTextContent(
      /1 oferta de patrocinio vence/,
    );
  });
});

describe("Correo", () => {
  it("el ícono del encabezado cuenta los correos sin leer", () => {
    const b = seed();
    mailOffer("energetica_real", b);
    renderAt("/correo");
    expect(screen.getByTestId("mail-link")).toHaveAccessibleName("Correo (1 sin leer)");
    expect(screen.getByTestId("mail-unread")).toHaveTextContent("1");
  });

  it("la oferta de Energética Real explica el motivo y al aceptarla queda en Patrocinadores", async () => {
    const user = userEvent.setup();
    const b = seed();
    mailOffer("energetica_real", b);
    renderAt("/correo");
    const item = screen.getByTestId("mail-item-oferta");
    expect(item).toHaveTextContent("Energética Real te busca por ser energético");
    expect(within(item).getByTestId("mail-deadline")).toHaveTextContent("Quedan 3 días");

    await user.click(item);
    expect(screen.getByTestId("mail-subject")).toHaveTextContent(
      "Energética Real te busca por ser energético",
    );
    expect(screen.getByTestId("mail-body")).toHaveTextContent(/Sofía Vega/);
    const terms = screen.getByTestId("offer-terms");
    expect(terms).toHaveTextContent(/Sin condiciones/);
    expect(terms).toHaveTextContent(/Paga el 50% de las sesiones de pago de entrenamiento/);
    expect(terms).toHaveTextContent(/Duración: 7 días/);
    expect(screen.getByTestId("offer-deadline")).toHaveTextContent(/Quedan 3 días/);
    expect(screen.queryByTestId("mail-unread")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("offer-accept"));
    expect(screen.getByTestId("offer-status")).toHaveTextContent(/Aceptaste la oferta/);
    await user.click(screen.getByTestId("mail-to-sponsors"));
    const contract = screen.getByTestId("contract-energetica_real");
    expect(contract).toHaveTextContent(/Por Sofía Vega/);
    expect(contract).toHaveTextContent(/Paga el 50%/);
    expect(screen.getByRole("heading", { name: "Patrocinadores del gym" })).toBeInTheDocument();
  });

  it("rechazar deja la oferta archivada en el historial", async () => {
    const user = userEvent.setup();
    const b = seed();
    const mail = mailOffer("kiosco_don_lalo", b);
    renderAt(mailPath(mail.id));
    await user.click(screen.getByTestId("offer-decline"));
    expect(screen.getByTestId("offer-status")).toHaveTextContent(/Rechazaste/);
    await user.click(screen.getByTestId("mail-to-sponsors"));
    expect(screen.getByTestId("history-kiosco_don_lalo")).toHaveTextContent(/Oferta rechazada/);
  });

  it("una oferta sin responder desaparece a los 3 días de juego", () => {
    const b = seed();
    const mail = mailOffer("energetica_real", b);
    passDays(3);
    expect(store().mailbox.items.some((m) => m.id === mail.id)).toBe(false);
    renderAt(mailPath(mail.id));
    expect(screen.getByTestId("mail-missing")).toBeInTheDocument();
  });

  it("la renovación llega al correo y también se puede renovar desde Patrocinadores", async () => {
    const user = userEvent.setup();
    const b = seed();
    store().answerOffer(mailOffer("kiosco_don_lalo", b).id, true);
    const { unmount } = renderAt("/patrocinadores");
    expect(screen.getByTestId("renew-kiosco_don_lalo")).toBeDisabled();
    unmount();

    passDays(4);
    renderAt("/correo");
    expect(
      screen
        .getAllByTestId("mail-item-oferta")
        .some((el) => /Kiosco Don Lalo quiere renovar el contrato/.test(el.textContent ?? "")),
    ).toBe(true);
    await user.click(screen.getByText("Kiosco Don Lalo quiere renovar el contrato"));
    expect(screen.getByTestId("offer-accept")).toHaveTextContent("Renovar");
    await user.click(screen.getByTestId("mail-to-sponsors"));
    expect(screen.getByTestId("renew-info-kiosco_don_lalo")).toHaveTextContent(
      /para renovar/,
    );
    await user.click(screen.getByTestId("renew-kiosco_don_lalo"));
    expect(screen.getByRole("alert")).toHaveTextContent("Renovaste con Kiosco Don Lalo.");
    expect(screen.getByTestId("contract-kiosco_don_lalo")).toHaveTextContent(/renovado 1 vez/);
  });
});

describe("Personal de patrocinadores", () => {
  it("el kinesiólogo prestado se muestra como Próximamente y sin sueldo", () => {
    const b = seed();
    useManagerStore.setState({
      boxers: store().boxers.map((x) => (x.id === b.id ? { ...x, vitalidad: 60 } : x)),
    });
    store().answerOffer(mailOffer("clinica_movimiento", store().getBoxer(b.id)!).id, true);
    renderAt("/entrenadores");
    const staff = screen.getByTestId("sponsor-staff-kinesiologo");
    expect(staff).toHaveTextContent(/Kinesiólogo/);
    expect(staff).toHaveTextContent(/Sin sueldo/);
    expect(staff).toHaveTextContent(/Próximamente/);
    expect(staff).toHaveTextContent(/Clínica Movimiento/);
  });
});
