import { beforeEach, describe, expect, it, vi } from "vitest";
import { useManagerStore } from "../src/stores/managerStore";

describe("managerStore local persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
  });

  it("carga rivales por defecto al hidratar uid", () => {
    useManagerStore.getState().loadForUid("uid-a");
    const rivals = useManagerStore.getState().rivals();
    expect(rivals.length).toBeGreaterThanOrEqual(2);
    expect(rivals.map((r) => r.nickname)).toEqual(
      expect.arrayContaining(["El Martillo", "La Cobra"]),
    );
  });

  it("persiste gym y boxeadores por uid", () => {
    const store = useManagerStore.getState();
    store.loadForUid("uid-b");
    store.setGym({
      name: "Ring Sur",
      city: "Valparaíso",
      country: "Chile",
    });
    store.addBoxer({
      name: "Ana Pérez",
      nickname: "La Furia",
      weightClass: "Ligero",
      fuerza: 45,
      agilidad: 50,
      vitalidad: 40,
      style: "estilista",
    });

    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-b");
    expect(useManagerStore.getState().gym?.name).toBe("Ring Sur");
    expect(useManagerStore.getState().roster()).toHaveLength(1);
    expect(useManagerStore.getState().roster()[0]?.name).toBe("Ana Pérez");
  });

  it("setGym sin uid no muta estado y retorna null", () => {
    const result = useManagerStore.getState().setGym({
      name: "Fantasma",
      city: "Santiago",
      country: "Chile",
    });
    expect(result).toBeNull();
    expect(useManagerStore.getState().gym).toBeNull();
  });

  it("setGym sigue en memoria si localStorage.setItem lanza", () => {
    const store = useManagerStore.getState();
    store.loadForUid("uid-storage-blocked");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });
    try {
      const result = useManagerStore.getState().setGym({
        name: "Ring Memoria",
        city: "Santiago",
        country: "Chile",
        logoUrl: "",
      });
      expect(result?.name).toBe("Ring Memoria");
      expect(useManagerStore.getState().gym?.name).toBe("Ring Memoria");
    } finally {
      setItem.mockRestore();
    }
  });

  it("finishEvent actualiza marcador del boxeador", () => {
    const store = useManagerStore.getState();
    store.loadForUid("uid-c");
    const boxer = store.addBoxer({
      name: "Carlos",
      nickname: "",
      weightClass: "Medio",
      fuerza: 50,
      agilidad: 45,
      vitalidad: 45,
      style: "fajador",
    });
    const rival = store.rivals()[0]!;
    const event = store.createEvent({
      date: "2026-11-24",
      eventType: "friendly",
      boxerId: boxer.id,
      rivalId: rival.id,
    });
    store.finishEvent(event.id, {
      outcome: "win",
      summary: "KO",
      finishedAt: new Date().toISOString(),
    });
    expect(useManagerStore.getState().getEvent(event.id)?.status).toBe("done");
    expect(useManagerStore.getState().getBoxer(boxer.id)?.wins).toBe(1);
  });
});
