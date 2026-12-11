/**
 * Game holidays: fixed month/day dates of the game calendar, in the style of
 * Christmas, New Year or Thanksgiving. They only read the game date
 * (YYYY-MM-DD), never the real clock.
 */

export type GameHoliday = {
  id: string;
  label: string;
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
  blurb: string;
};

export const GAME_HOLIDAYS: readonly GameHoliday[] = [
  { id: "ano-nuevo", label: "Año Nuevo del Ring", month: 1, day: 1, blurb: "El gym abre el año con caras nuevas." },
  { id: "corazon-valiente", label: "Día del Corazón Valiente", month: 2, day: 14, blurb: "Hoy se boxea con el corazón." },
  { id: "pascua-guante", label: "Pascua del Guante", month: 4, day: 5, blurb: "Se reparten guantes de chocolate en el barrio." },
  { id: "dia-sparring", label: "Día del Sparring", month: 5, day: 1, blurb: "Todos los gyms celebran a quienes ponen el cuerpo." },
  { id: "aniversario-campeon", label: "Aniversario del Campeón", month: 7, day: 20, blurb: "Se recuerda la primera gran pelea del circuito." },
  { id: "noche-mascaras", label: "Noche de las Máscaras", month: 10, day: 31, blurb: "Los boxeadores entrenan disfrazados." },
  { id: "dia-gracias", label: "Día de Gracias del Boxeo", month: 11, day: 26, blurb: "El barrio agradece a su gym con una cena." },
  { id: "nochebuena", label: "Nochebuena del Cuadrilátero", month: 12, day: 24, blurb: "Luces en las cuerdas y ponche en el vestuario." },
  { id: "navidad", label: "Navidad del Ring", month: 12, day: 25, blurb: "Hay regalos bajo el ring para todos." },
  { id: "fin-ano", label: "Fin de Año del Campeón", month: 12, day: 31, blurb: "Último round del año: fuegos artificiales en el gym." },
];

{
  const seen = new Set<string>();
  for (const h of GAME_HOLIDAYS) {
    const key = `${h.month}-${h.day}`;
    if (h.month < 1 || h.month > 12 || h.day < 1 || h.day > 31 || seen.has(key)) {
      throw new Error(`Feriado inválido: ${h.id}`);
    }
    seen.add(key);
  }
}

function monthDay(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
  return { year, month, day };
}

/** The game holiday on `date` (YYYY-MM-DD), or null. */
export function holidayOn(date: string): GameHoliday | null {
  const { month, day } = monthDay(date);
  return GAME_HOLIDAYS.find((h) => h.month === month && h.day === day) ?? null;
}

export function isHoliday(date: string): boolean {
  return holidayOn(date) !== null;
}

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Next holiday strictly after `date`, with its date and the days until it. */
export function nextHoliday(date: string): { holiday: GameHoliday; date: string; daysLeft: number } {
  const { year } = monthDay(date);
  const from = Date.parse(`${date}T00:00:00Z`);
  for (const y of [year, year + 1]) {
    for (const h of GAME_HOLIDAYS) {
      const at = iso(y, h.month, h.day);
      if (at > date) {
        return { holiday: h, date: at, daysLeft: Math.round((Date.parse(`${at}T00:00:00Z`) - from) / 86_400_000) };
      }
    }
  }
  throw new Error("Sin feriados en el calendario");
}
