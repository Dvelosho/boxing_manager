import { ChangeEvent } from "react";
import {
  emptyGymLogo,
  findSilhouette,
  silhouettesForLayer,
  type GymLogoLayer,
  type GymLogoSpec,
} from "../../data/gymLogo";

type Props = {
  value: GymLogoSpec;
  onChange: (next: GymLogoSpec) => void;
};

const LAYER_META: { n: 1 | 2 | 3; title: string; hint: string }[] = [
  { n: 1, title: "Capa 1 · Escudo", hint: "Figura base. Tamaño y color." },
  { n: 2, title: "Capa 2 · Overlay", hint: "Detalle o inicial. Tamaño y color." },
  { n: 3, title: "Capa 3 · Boxeo", hint: "Guantes / acentos. Solo silueta o imagen." },
];

function LayerPreview({
  layer,
  z,
}: {
  layer: GymLogoLayer;
  z: number;
}) {
  const sil = findSilhouette(layer.sourceId);
  const scale = Math.min(1.5, Math.max(0.5, layer.scale || 1));
  return (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
      style={{ zIndex: z, transform: `scale(${scale})` }}
    >
      {layer.imageUrl ? (
        <img
          src={layer.imageUrl}
          alt=""
          className="h-[85%] w-[85%] object-contain"
        />
      ) : sil && sil.paths.length > 0 ? (
        <svg viewBox="0 0 100 100" className="h-[90%] w-[90%]" aria-hidden>
          {sil.paths.map((d, i) => (
            <path key={i} d={d} fill={layer.color || "#fff"} />
          ))}
        </svg>
      ) : null}
    </div>
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function GymLogoComposer({ value, onChange }: Props) {
  const spec = value.layers?.length === 3 ? value : emptyGymLogo();

  function patchLayer(index: 0 | 1 | 2, patch: Partial<GymLogoLayer>) {
    const layers = [...spec.layers] as GymLogoSpec["layers"];
    layers[index] = { ...layers[index]!, ...patch };
    onChange({ layers });
  }

  async function onUpload(index: 0 | 1 | 2, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    const imageUrl = await readFileAsDataUrl(file);
    patchLayer(index, { sourceId: "upload", imageUrl });
  }

  return (
    <div className="flex flex-col gap-4" data-testid="gym-logo-composer">
      <div className="flex items-center gap-4">
        <div
          className="relative h-24 w-24 shrink-0 overflow-hidden rounded-md border border-white/15 bg-gradient-to-b from-black/50 to-black/80"
          data-testid="gym-logo-preview"
          aria-label="Vista previa del logo"
        >
          {spec.layers.map((layer, i) => (
            <LayerPreview key={i} layer={layer} z={i + 1} />
          ))}
        </div>
        <p className="text-xs text-[var(--color-muted)]">
          Tres capas: escudo, overlay y acento de boxeo. Podés elegir una
          silueta del pool o subir una imagen por capa.
        </p>
      </div>

      {LAYER_META.map((meta, idx) => {
        const index = idx as 0 | 1 | 2;
        const layer = spec.layers[index]!;
        const pool = silhouettesForLayer(meta.n);
        const editableStyle = meta.n !== 3;
        return (
          <fieldset
            key={meta.n}
            className="rounded-md border border-white/10 bg-white/5 p-3"
            data-testid={`gym-logo-layer-${meta.n}`}
          >
            <legend className="px-1 font-display text-sm">{meta.title}</legend>
            <p className="mb-2 text-[11px] text-[var(--color-muted)]">
              {meta.hint}
            </p>
            <div className="flex flex-wrap gap-2">
              {pool.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`min-h-touch rounded-md border px-3 text-xs ${
                    layer.sourceId === s.id && !layer.imageUrl
                      ? "border-brand bg-brand/20"
                      : "border-white/15 bg-black/20"
                  }`}
                  onClick={() =>
                    patchLayer(index, {
                      sourceId: s.id,
                      imageUrl: null,
                    })
                  }
                >
                  {s.label}
                </button>
              ))}
              <label className="min-h-touch inline-flex cursor-pointer items-center rounded-md border border-dashed border-white/25 px-3 text-xs">
                Subir imagen
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => void onUpload(index, e)}
                  data-testid={`gym-logo-upload-${meta.n}`}
                />
              </label>
            </div>
            {editableStyle && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[var(--color-muted)]">Tamaño</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={layer.scale}
                    onChange={(e) =>
                      patchLayer(index, { scale: Number(e.target.value) })
                    }
                    data-testid={`gym-logo-scale-${meta.n}`}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[var(--color-muted)]">Color</span>
                  <input
                    type="color"
                    value={layer.color || "#ffffff"}
                    onChange={(e) =>
                      patchLayer(index, { color: e.target.value })
                    }
                    className="h-10 w-full cursor-pointer rounded-md border border-white/15 bg-transparent"
                    data-testid={`gym-logo-color-${meta.n}`}
                  />
                </label>
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
