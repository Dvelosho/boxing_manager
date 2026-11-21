export type StatRow = {
  key: string;
  label: string;
  value: number;
  max: number;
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
  guardia_preferida: string;
  guardia_preferida_label: string;
  primary: StatRow[];
  primary_label: string;
  simulation: StatRow[];
  training_levels: Record<string, number>;
  habilidades: HabilidadItem[];
  status: {
    energia: number;
    moral: number;
    salud: number;
    estado: string;
    estado_label: string;
  };
  record: string;
};
