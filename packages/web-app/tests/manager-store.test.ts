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
    expect(rivals).toHaveLength(5);
    expect(rivals.map((r) => r.nickname)).toEqual(
      expect.arrayContaining(["Relámpago", "La Roca", "Esquina", "Halcón", "El Muro"]),
    );
    for (const r of rivals) {
      expect(r.face).toBeTruthy();
      expect(r.gymName).toBeTruthy();
      expect(r.gymLogo?.layers).toHaveLength(3);
    }
  });

  it("un boxeador nuevo recibe los combos de sus 2 golpes iniciales", () => {
    const store = useManagerStore.getState();
    store.loadForUid("uid-combos");
    const boxer = store.addBoxer({
      name: "Leo Díaz",
      nickname: "El Rayo",
      weightClass: "Ligero",
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: "estilista",
      learnedGuards: ["alta", "baja"],
      skills: { hook: 30, uppercut: 30 },
    });
    expect(boxer.learnedCombos).toEqual(["hook_uppercut"]);
    expect(boxer.combosSkill).toBeGreaterThan(0);
    expect(boxer.combosSkill).toBeLessThanOrEqual(20);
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
      learnedGuards: ["alta", "philly_shell"],
      skills: { jab: 30, uppercut: 30 },
    });

    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-b");
    expect(useManagerStore.getState().gym?.name).toBe("Ring Sur");
    expect(useManagerStore.getState().roster()).toHaveLength(1);
    const ana = useManagerStore.getState().roster()[0]!;
    expect(ana.name).toBe("Ana Pérez");
    expect(ana.learnedGuards).toEqual(["alta", "philly_shell"]);
    expect(Object.keys(ana.skills).sort()).toEqual(["jab", "uppercut"]);
  });

  it("normaliza boxeadores antiguos sin unlocks al hidratar", () => {
    localStorage.setItem(
      "bm-manager-v1:uid-legacy",
      JSON.stringify({
        version: 1,
        uid: "uid-legacy",
        gym: null,
        boxers: [
          {
            id: "boxer-old",
            name: "Viejo",
            nickname: "",
            weightClass: "Medio",
            fuerza: 40,
            agilidad: 40,
            vitalidad: 40,
            style: "estilista",
            wins: 0,
            losses: 0,
            draws: 0,
            isRival: false,
            createdAt: new Date().toISOString(),
          },
        ],
        events: [],
        updatedAt: new Date().toISOString(),
      }),
    );
    useManagerStore.getState().loadForUid("uid-legacy");
    const boxer = useManagerStore.getState().getBoxer("boxer-old");
    expect(boxer?.learnedGuards).toEqual(["alta", "baja"]);
    expect(Object.keys(boxer?.skills ?? {}).sort()).toEqual(["cross", "jab"]);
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
