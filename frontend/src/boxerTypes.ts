export type StatRow = {
  key: string;
  label: string;
  value: number;
  max: number;
  /** Human-readable derived formula for secondary tooltips. */
  formula?: string;
};

export type HabilidadItem = {
  slug: string;
  nombre: string;
  kind: string;
  bucket: string;
  costo_energia: number;
  energy_cost: string;
  description: string;
};

export type GuardiaCard = {
  id: number;
  nombre: string;
  descripcion: string;
  descripcion_ventajas: string;
  descripcion_desventajas: string;
  bonificacion_daño: number;
  bonificacion_velocidad: number;
  bonificacion_defensa: number;
  penalizacion_daño: number;
  penalizacion_velocidad: number;
  penalizacion_defensa: number;
  mods_summary: string;
};

export type PosturaCard = {
  id: number;
  nombre: string;
  descripcion: string;
  descripcion_ventajas: string;
  descripcion_desventajas: string;
  bonificacion_daño: number;
  bonificacion_velocidad: number;
  bonificacion_defensa: number;
  penalizacion_daño: number;
  penalizacion_velocidad: number;
  penalizacion_defensa: number;
  mods_summary: string;
};

export type GolpeCard = {
  id: number;
  nombre: string;
  descripcion: string;
  costo_energia: number;
  daño_base: number;
  velocidad_ejecucion: number;
  probabilidad_acierto: number;
};

export type CombatCatalog = {
  guardias: GuardiaCard[];
  posturas: PosturaCard[];
  golpes: GolpeCard[];
  max_golpes_preferidos: number;
};

export type BoxerProfilePayload = {
  id: number;
  nombre: string;
  apodo: string;
  display_name: string;
  foto_url: string | null;
  categoria_peso: string;
  categoria_peso_label: string;
  postura_combate: string;
  postura_combate_label: string;
  postura_actual_id: number | null;
  guardia_preferida: string;
  guardia_preferida_label: string;
  guardia_actual_id: number | null;
  golpes_preferidos: GolpeCard[];
  primary: StatRow[];
  primary_label: string;
  simulation: StatRow[];
  training_levels: Record<string, number>;
  habilidades: HabilidadItem[];
  catalog: CombatCatalog;
  status: {
    energia: number;
    moral: number;
    salud: number;
    estado: string;
    estado_label: string;
  };
  record: string;
};

export type BoxerStylePatch = {
  guardia_actual_id?: number | null;
  postura_actual_id?: number | null;
  golpes_preferidos?: number[];
};
