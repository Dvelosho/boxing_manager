/**
 * Country → region → city catalogs for gym creation (cascading dropdowns).
 *
 * Countries with official data (one JSON file per country under
 * `./locations/`) get region + city lists. The rest keep a minimal city list
 * and a free-text region until their data file exists.
 */
import clData from "./locations/cl.json";

export type LocationOption = { id: string; label: string };

export type GymCity = LocationOption & { timezone: string };

export type GymRegion = LocationOption & {
  timezone: string;
  /** Sorted alphabetically for the dropdown. */
  cities: GymCity[];
  /** Regional capital (first entry in the data file). */
  defaultCityId: string;
};

export type CountryLocationData = LocationOption & {
  timezone: string;
  defaultRegionId: string;
  regions: GymRegion[];
};

/** Shape of `locations/<country>.json`. */
export type RawCountryLocationData = {
  id: string;
  label: string;
  timezone: string;
  defaultRegionId?: string;
  regions: {
    id: string;
    label: string;
    timezone?: string;
    cities: string[];
    cityTimezones?: Record<string, string>;
  }[];
};

export type GymCountry = LocationOption & {
  /** Minimal city list for countries without official region data. */
  fallbackCities: LocationOption[];
};

export function locationSlug(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildCountryLocationData(
  raw: RawCountryLocationData,
): CountryLocationData {
  const regions: GymRegion[] = raw.regions.map((r) => {
    const regionTz = r.timezone ?? raw.timezone;
    const cities = r.cities
      .map((label) => ({
        id: locationSlug(label),
        label,
        timezone: r.cityTimezones?.[label] ?? regionTz,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
    return {
      id: r.id,
      label: r.label,
      timezone: regionTz,
      cities,
      defaultCityId: locationSlug(r.cities[0] ?? ""),
    };
  });
  return {
    id: raw.id,
    label: raw.label,
    timezone: raw.timezone,
    defaultRegionId: raw.defaultRegionId ?? regions[0]?.id ?? "",
    regions,
  };
}

const OFFICIAL_DATA: Record<string, RawCountryLocationData> = {
  CL: clData as RawCountryLocationData,
};

const builtCache = new Map<string, CountryLocationData>();

/** Official region/city data for a country, or null when not available yet. */
export function countryLocations(
  countryId: string | null | undefined,
): CountryLocationData | null {
  if (!countryId) return null;
  const cached = builtCache.get(countryId);
  if (cached) return cached;
  const raw = OFFICIAL_DATA[countryId];
  if (!raw) return null;
  const built = buildCountryLocationData(raw);
  builtCache.set(countryId, built);
  return built;
}

export function hasOfficialRegions(countryId: string | null | undefined): boolean {
  return countryLocations(countryId) !== null;
}

export const GYM_COUNTRIES: GymCountry[] = [
  { id: "CL", label: "Chile", fallbackCities: [] },
  {
    id: "AR",
    label: "Argentina",
    fallbackCities: [
      { id: "buenos-aires", label: "Buenos Aires" },
      { id: "cordoba", label: "Córdoba" },
      { id: "rosario", label: "Rosario" },
      { id: "mendoza", label: "Mendoza" },
    ],
  },
  {
    id: "MX",
    label: "México",
    fallbackCities: [
      { id: "cdmx", label: "Ciudad de México" },
      { id: "guadalajara", label: "Guadalajara" },
      { id: "monterrey", label: "Monterrey" },
      { id: "tijuana", label: "Tijuana" },
    ],
  },
  {
    id: "ES",
    label: "España",
    fallbackCities: [
      { id: "madrid", label: "Madrid" },
      { id: "barcelona", label: "Barcelona" },
      { id: "valencia", label: "Valencia" },
      { id: "sevilla", label: "Sevilla" },
    ],
  },
  {
    id: "US",
    label: "Estados Unidos",
    fallbackCities: [
      { id: "los-angeles", label: "Los Ángeles" },
      { id: "new-york", label: "Nueva York" },
      { id: "las-vegas", label: "Las Vegas" },
      { id: "miami", label: "Miami" },
    ],
  },
  {
    id: "CO",
    label: "Colombia",
    fallbackCities: [
      { id: "bogota", label: "Bogotá" },
      { id: "medellin", label: "Medellín" },
      { id: "cali", label: "Cali" },
      { id: "barranquilla", label: "Barranquilla" },
    ],
  },
];

export function countryLabel(countryId: string): string {
  return GYM_COUNTRIES.find((c) => c.id === countryId)?.label ?? countryId;
}

export function regionsForCountry(countryId: string): GymRegion[] {
  return countryLocations(countryId)?.regions ?? [];
}

export function findRegion(
  countryId: string,
  regionId: string | null | undefined,
): GymRegion | undefined {
  if (!regionId) return undefined;
  return regionsForCountry(countryId).find((r) => r.id === regionId);
}

/** Every city of a country, for the gym form that only asks country and city. */
export function citiesForCountry(countryId: string): LocationOption[] {
  const data = countryLocations(countryId);
  if (!data) return citiesFor(countryId);
  const seen = new Set<string>();
  const cities: LocationOption[] = [];
  for (const region of data.regions) {
    for (const city of region.cities) {
      if (seen.has(city.id)) continue;
      seen.add(city.id);
      cities.push({ id: city.id, label: city.label });
    }
  }
  return cities.sort((a, b) => a.label.localeCompare(b.label, "es"));
}

/** Cities for the city dropdown: region list when official data exists, else the minimal list. */
export function citiesFor(
  countryId: string,
  regionId?: string | null,
): LocationOption[] {
  const data = countryLocations(countryId);
  if (data) return findRegion(countryId, regionId)?.cities ?? [];
  return GYM_COUNTRIES.find((c) => c.id === countryId)?.fallbackCities ?? [];
}

export function regionLabel(countryId: string, regionId: string): string {
  return findRegion(countryId, regionId)?.label ?? regionId;
}

/** Region that contains a city id (official data only). */
export function regionOfCity(
  countryId: string | null | undefined,
  cityId: string | null | undefined,
): GymRegion | undefined {
  if (!cityId) return undefined;
  return countryLocations(countryId)?.regions.find((r) =>
    r.cities.some((c) => c.id === cityId),
  );
}

export function cityLabel(countryId: string, cityId: string): string {
  const region = regionOfCity(countryId, cityId);
  const hit =
    region?.cities.find((c) => c.id === cityId) ??
    citiesFor(countryId).find((c) => c.id === cityId);
  return hit?.label ?? cityId;
}

/** IANA timezone from official data (city → region → country), or null. */
export function officialTimezone(
  countryId: string | null | undefined,
  cityId: string | null | undefined,
): string | null {
  const data = countryLocations(countryId);
  if (!data) return null;
  const region = regionOfCity(countryId, cityId);
  return region?.cities.find((c) => c.id === cityId)?.timezone ?? data.timezone;
}

export type GymLocationFields = {
  city: string;
  country: string;
  countryId?: string | null;
  cityId?: string | null;
  region?: string | null;
  regionId?: string | null;
};

/**
 * Backfill region fields on saves created before regions existed (country +
 * city only). Ids are inferred from catalog ids or, failing that, labels.
 */
export function normalizeGymLocation<T extends GymLocationFields>(gym: T): T {
  if (gym.region !== undefined && gym.regionId !== undefined) return gym;
  const countryId =
    gym.countryId ??
    GYM_COUNTRIES.find(
      (c) => locationSlug(c.label) === locationSlug(gym.country ?? ""),
    )?.id ??
    null;
  const cityId =
    gym.cityId ?? (gym.city ? locationSlug(gym.city) : null);
  const region = regionOfCity(countryId, cityId);
  if (!region) {
    return {
      ...gym,
      region: gym.region ?? null,
      regionId: gym.regionId ?? null,
    };
  }
  return {
    ...gym,
    countryId,
    cityId,
    region: region.label,
    regionId: region.id,
  };
}
