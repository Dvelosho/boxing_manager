import { describe, expect, it } from "vitest";
import {
  buildCountryLocationData,
  cityLabel,
  citiesFor,
  countryLocations,
  hasOfficialRegions,
  locationSlug,
  normalizeGymLocation,
  regionsForCountry,
} from "../src/data/gymLocations";
import { timezoneFromLocation } from "../src/data/playerTimezone";
import clRaw from "../src/data/locations/cl.json";

describe("gymLocations · Chile", () => {
  it("tiene las 16 regiones oficiales y 346 comunas con ids únicos", () => {
    const regions = regionsForCountry("CL");
    expect(regions).toHaveLength(16);
    expect(new Set(regions.map((r) => r.id)).size).toBe(16);
    const cities = regions.flatMap((r) => r.cities);
    expect(cities).toHaveLength(346);
    expect(new Set(cities.map((c) => c.id)).size).toBe(346);
  });

  it("ciudades dependen de la región, ordenadas alfabéticamente", () => {
    const rm = citiesFor("CL", "metropolitana").map((c) => c.label);
    expect(rm).toContain("Ñuñoa");
    expect(rm).not.toContain("Valparaíso");
    expect([...rm].sort((a, b) => a.localeCompare(b, "es"))).toEqual(rm);
    expect(citiesFor("CL", null)).toEqual([]);
  });

  it("capital regional como ciudad por defecto", () => {
    const data = countryLocations("CL")!;
    expect(data.defaultRegionId).toBe("metropolitana");
    const byId = Object.fromEntries(data.regions.map((r) => [r.id, r]));
    expect(byId["metropolitana"]!.defaultCityId).toBe("santiago");
    expect(byId["biobio"]!.defaultCityId).toBe("concepcion");
    expect(byId["nuble"]!.defaultCityId).toBe("chillan");
  });

  it("zona horaria: Magallanes e Isla de Pascua", () => {
    expect(timezoneFromLocation("CL", "santiago")).toBe("America/Santiago");
    expect(timezoneFromLocation("CL", "punta-arenas")).toBe("America/Punta_Arenas");
    expect(timezoneFromLocation("CL", "isla-de-pascua")).toBe("Pacific/Easter");
    expect(timezoneFromLocation("CL", "desconocida")).toBe("America/Santiago");
    expect(timezoneFromLocation("MX", "tijuana")).toBe("America/Tijuana");
  });

  it("slug sin tildes ni apóstrofes", () => {
    expect(locationSlug("Ñuñoa")).toBe("nunoa");
    expect(locationSlug("O'Higgins")).toBe("ohiggins");
    expect(locationSlug("San Pedro de la Paz")).toBe("san-pedro-de-la-paz");
  });

  it("estructura extensible: un JSON nuevo por país produce regiones", () => {
    const built = buildCountryLocationData({
      id: "XX",
      label: "Testlandia",
      timezone: "UTC",
      regions: [{ id: "norte", label: "Norte", cities: ["Beta", "Alfa"] }],
    });
    expect(built.defaultRegionId).toBe("norte");
    expect(built.regions[0]!.cities.map((c) => c.id)).toEqual(["alfa", "beta"]);
    expect(built.regions[0]!.defaultCityId).toBe("beta");
    expect(clRaw.regions).toHaveLength(16);
  });

  it("países sin datos oficiales conservan su lista mínima", () => {
    expect(hasOfficialRegions("CL")).toBe(true);
    expect(hasOfficialRegions("AR")).toBe(false);
    expect(citiesFor("AR").map((c) => c.id)).toContain("rosario");
    expect(cityLabel("AR", "rosario")).toBe("Rosario");
    expect(cityLabel("CL", "vina-del-mar")).toBe("Viña del Mar");
  });
});

describe("normalizeGymLocation (saves antiguos)", () => {
  it("infiere región desde país + ciudad por id", () => {
    const out = normalizeGymLocation({
      city: "Concepción",
      country: "Chile",
      countryId: "CL",
      cityId: "concepcion",
    });
    expect(out.regionId).toBe("biobio");
    expect(out.region).toBe("Biobío");
    expect(out.cityId).toBe("concepcion");
  });

  it("infiere ids desde etiquetas cuando no hay ids", () => {
    const out = normalizeGymLocation({ city: "Valparaíso", country: "Chile" });
    expect(out.countryId).toBe("CL");
    expect(out.cityId).toBe("valparaiso");
    expect(out.regionId).toBe("valparaiso");
  });

  it("otros países o ciudades desconocidas: región null, resto intacto", () => {
    const mx = normalizeGymLocation({
      city: "Ciudad de México",
      country: "México",
      countryId: "MX",
      cityId: "cdmx",
    });
    expect(mx).toMatchObject({ cityId: "cdmx", region: null, regionId: null });
    const unknown = normalizeGymLocation({ city: "Atlantis", country: "Chile" });
    expect(unknown).toMatchObject({
      city: "Atlantis",
      region: null,
      regionId: null,
    });
    expect(unknown.countryId).toBeUndefined();
  });

  it("no toca gyms que ya tienen región", () => {
    const gym = {
      city: "Santiago",
      country: "Chile",
      countryId: "CL",
      cityId: "santiago",
      region: "Otra",
      regionId: null,
    };
    expect(normalizeGymLocation(gym)).toBe(gym);
  });
});

describe("carga de save antiguo (solo país + ciudad)", () => {
  it("backfill de región sin tocar el timezone guardado del jugador", async () => {
    const { useManagerStore } = await import("../src/stores/managerStore");
    localStorage.clear();
    useManagerStore.getState().clear();
    localStorage.setItem(
      "bm-manager-v1:uid-legacy-loc",
      JSON.stringify({
        version: 1,
        uid: "uid-legacy-loc",
        gym: {
          id: "gym-legacy",
          name: "Ring Viejo",
          city: "Antofagasta",
          country: "Chile",
          countryId: "CL",
          cityId: "antofagasta",
          logoUrl: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        playerTimezone: "Europe/Madrid",
        gameDate: "2026-06-01",
        boxers: [],
        events: [],
        updatedAt: "2026-06-01T00:00:00.000Z",
      }),
    );
    useManagerStore.getState().loadForUid("uid-legacy-loc");
    const state = useManagerStore.getState();
    expect(state.gym).toMatchObject({
      id: "gym-legacy",
      city: "Antofagasta",
      cityId: "antofagasta",
      region: "Antofagasta",
      regionId: "antofagasta",
    });
    expect(state.playerTimezone).toBe("Europe/Madrid");
  });
});
