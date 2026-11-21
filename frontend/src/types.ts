export type BoxerRef = {
  id: number;
  nombre: string;
  apodo: string;
  display_name: string;
  gym_id: number;
  gym_nombre: string;
};

export type DashboardEvent = {
  id: number;
  kind: string;
  date: string;
  time: string;
  match_type: string;
  match_type_label: string;
  status: string;
  status_label: string;
  own_boxer: BoxerRef;
  opponent: BoxerRef;
  boxer_a: BoxerRef;
  boxer_b: BoxerRef;
  url: string;
  precombat_url: string;
  config_locked: boolean;
  needs_setup: boolean;
};

export type DashboardDay = {
  date: string;
  weekday: string;
  day: number;
  is_today: boolean;
  has_fight: boolean;
  events: DashboardEvent[];
};

export type DashboardGym = {
  id: number;
  nombre: string;
  ubicacion: string;
  nivel: number;
  logo_url: string | null;
  detail_url: string;
};

export type DashboardPayload = {
  today: string;
  week_start: string;
  week_end: string;
  gym: DashboardGym | null;
  days: DashboardDay[];
  events: DashboardEvent[];
};
