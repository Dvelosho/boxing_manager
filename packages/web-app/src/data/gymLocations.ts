/**
 * Country → city catalogs for gym creation (cascading dropdowns).
 */

export type GymCountry = {
  id: string;
  label: string;
  cities: { id: string; label: string }[];
};

export const GYM_COUNTRIES: GymCountry[] = [
  {
    id: "CL",
    label: "Chile",
    cities: [
      { id: "santiago", label: "Santiago" },
      { id: "valparaiso", label: "Valparaíso" },
      { id: "concepcion", label: "Concepción" },
      { id: "antofagasta", label: "Antofagasta" },
    ],
  },
  {
    id: "AR",
    label: "Argentina",
    cities: [
      { id: "buenos-aires", label: "Buenos Aires" },
      { id: "cordoba", label: "Córdoba" },
      { id: "rosario", label: "Rosario" },
      { id: "mendoza", label: "Mendoza" },
    ],
  },
  {
    id: "MX",
    label: "México",
    cities: [
      { id: "cdmx", label: "Ciudad de México" },
      { id: "guadalajara", label: "Guadalajara" },
      { id: "monterrey", label: "Monterrey" },
      { id: "tijuana", label: "Tijuana" },
    ],
  },
  {
    id: "ES",
    label: "España",
    cities: [
      { id: "madrid", label: "Madrid" },
      { id: "barcelona", label: "Barcelona" },
      { id: "valencia", label: "Valencia" },
      { id: "sevilla", label: "Sevilla" },
    ],
  },
  {
    id: "US",
    label: "Estados Unidos",
    cities: [
      { id: "los-angeles", label: "Los Ángeles" },
      { id: "new-york", label: "Nueva York" },
      { id: "las-vegas", label: "Las Vegas" },
      { id: "miami", label: "Miami" },
    ],
  },
  {
    id: "CO",
    label: "Colombia",
    cities: [
      { id: "bogota", label: "Bogotá" },
      { id: "medellin", label: "Medellín" },
      { id: "cali", label: "Cali" },
      { id: "barranquilla", label: "Barranquilla" },
    ],
  },
];

export function citiesForCountry(countryId: string) {
  return GYM_COUNTRIES.find((c) => c.id === countryId)?.cities ?? [];
}

export function countryLabel(countryId: string): string {
  return GYM_COUNTRIES.find((c) => c.id === countryId)?.label ?? countryId;
}

export function cityLabel(countryId: string, cityId: string): string {
  return (
    citiesForCountry(countryId).find((c) => c.id === cityId)?.label ?? cityId
  );
}
