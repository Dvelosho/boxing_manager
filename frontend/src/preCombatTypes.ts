import type { CombatCatalog, GolpeCard, GuardiaCard, PosturaCard } from "./boxerTypes";

export type NetModifiers = {
  daño_pct: number;
  velocidad_pct: number;
  defensa_pct: number;
  daño_factor: number;
  velocidad_factor: number;
  defensa_factor: number;
  summary: string;
};

export type PreCombatConfig = {
  id: number;
  boxeador_id: number;
  combate_id: number;
  guardia_elegida: GuardiaCard;
  postura_elegida: PosturaCard;
  golpe_1: GolpeCard | null;
  golpe_2: GolpeCard | null;
  fecha_configuracion: string;
  locked: boolean;
  net_modifiers: NetModifiers;
};

export type PreCombatBoxerSlot = {
  id: number;
  display_name: string;
  nombre: string;
  defaults: {
    guardia_actual_id: number | null;
    postura_actual_id: number | null;
    golpes_preferidos: GolpeCard[];
    golpe_1_id: number | null;
    golpe_2_id: number | null;
  };
  config: PreCombatConfig | null;
  locked: boolean;
};

export type PreCombatPayload = {
  match: {
    id: number;
    status: string;
    status_label: string;
    match_type: string;
    match_type_label: string;
    scheduled_date: string;
    boxer_a: { id: number; display_name: string };
    boxer_b: { id: number; display_name: string };
    detail_url: string;
    is_pending: boolean;
  };
  boxers: PreCombatBoxerSlot[];
  catalog: CombatCatalog;
};

export type PreCombatConfirmBody = {
  boxeador_id: number;
  guardia_elegida_id: number;
  postura_elegida_id: number;
  golpe_1_id: number;
  golpe_2_id: number;
};
