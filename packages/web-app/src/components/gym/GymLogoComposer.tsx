import { ChangeEvent, PointerEvent, useRef, useState } from "react";
import {
  LOGO_PALETTES,
  LOGO_TRANSFORM,
  applyPalette,
  emptyGymLogo,
  findSilhouette,
  layerPositionStyle,
  normalizeGymLogo,
  silhouettesForLayer,
  type GymLogoLayer,
  type GymLogoSpec,
} from "../../data/gymLogo";

type Props = {
  value: GymLogoSpec;
  onChange: (next: GymLogoSpec) => void;
};

const LAYER_META: {
  n: 1 | 2 | 3;
  title: string;
  hint: string;
  movable: boolean;
}[] = [
  { n: 1, title: "Capa 1 · Escudo", hint: "Figura base. Tamaño y color.", movable: false },
  {
    n: 2,
    title: "Capa 2 · Overlay",
    hint: "Emblema o patrón. Arrastra en la vista previa; tamaño y rotación.",
    movable: true,
  },
  {
    n: 3,
    title: "Capa 3 · Boxeo",
    hint: "Acento de boxeo. Arrastra en la vista previa; tamaño y rotación.",
    movable: true,
  },
];

function LayerVisual({
  layer,
  interactive,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  testId,
}: {
  layer: GymLogoLayer;
  interactive: boolean;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLDivElement>) => void;
  testId?: string;
}) {
  const sil = findSilhouette(layer.sourceId);
  const pos = layerPositionStyle(layer);
  const hasContent = Boolean(layer.imageUrl) || Boolean(sil && sil.paths.length > 0);
  if (!hasContent) return null;

  return (
    <div
      className={`absolute h-[90%] w-[90%] ${
        interactive
          ? "cursor-grab touch-none active:cursor-grabbing"
          : "pointer-events-none"
      }`}
      style={{
        left: pos.left,
        top: pos.top,
        transform: pos.transform,
        zIndex: interactive ? 20 : undefined,
      }}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerUp : undefined}
      data-testid={testId}
      aria-hidden={!interactive}
    >
      {layer.imageUrl ? (
        <img
          src={layer.imageUrl}
          alt=""
          className="h-full w-full object-contain"
          draggable={false}
        />
      ) : sil && sil.paths.length > 0 ? (
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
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

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  layerIndex: 1 | 2;
};

export function GymLogoComposer({ value, onChange }: Props) {
  const spec = normalizeGymLogo(value.layers?.length === 3 ? value : emptyGymLogo());
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  /** Which movable layer receives drag (2 or 3). */
  const [activeMoveLayer, setActiveMoveLayer] = useState<2 | 3>(2);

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

  function beginDrag(layerIndex: 1 | 2, e: PointerEvent<HTMLDivElement>) {
    const layer = spec.layers[layerIndex]!;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.offsetX ?? 0,
      origY: layer.offsetY ?? 0,
      layerIndex,
    };
  }

  function moveDrag(e: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const box = previewRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = ((e.clientX - drag.startX) / rect.width) * 100;
    const dy = ((e.clientY - drag.startY) / rect.height) * 100;
    const offsetX = Math.min(
      LOGO_TRANSFORM.offsetMax,
      Math.max(LOGO_TRANSFORM.offsetMin, drag.origX + dx),
    );
    const offsetY = Math.min(
      LOGO_TRANSFORM.offsetMax,
      Math.max(LOGO_TRANSFORM.offsetMin, drag.origY + dy),
    );
    patchLayer(drag.layerIndex, { offsetX, offsetY });
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // already released
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="gym-logo-composer">
      <div className="flex items-start gap-4">
        <div
          ref={previewRef}
          className="relative h-36 w-36 shrink-0 overflow-hidden rounded-md border border-white/15 bg-gradient-to-b from-black/50 to-black/80"
          data-testid="gym-logo-preview"
          aria-label="Vista previa del logo"
        >
          {spec.layers.map((layer, i) => {
            const layerNum = (i + 1) as 1 | 2 | 3;
            const movable =
              LAYER_META[i]!.movable && activeMoveLayer === layerNum;
            return (
              <LayerVisual
                key={i}
                layer={layer}
                interactive={movable}
                testId={
                  LAYER_META[i]!.movable
                    ? `gym-logo-drag-layer-${layerNum}`
                    : undefined
                }
                onPointerDown={
                  movable
                    ? (e) => beginDrag((layerNum - 1) as 1 | 2, e)
                    : undefined
                }
                onPointerMove={movable ? moveDrag : undefined}
                onPointerUp={movable ? endDrag : undefined}
              />
            );
          })}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-xs text-[var(--color-muted)]">
            Tres capas: escudo, emblema y acento de boxeo. En las capas 2 y 3
            puedes arrastrar el ítem (mouse o táctil) y ajustar tamaño y
            rotación.
          </p>
          <div
            className="flex flex-wrap gap-2"
            data-testid="gym-logo-move-layer"
            role="group"
            aria-label="Capa a mover"
          >
            <button
              type="button"
              className={`min-h-touch rounded-md border px-3 text-xs ${
                activeMoveLayer === 2
                  ? "border-brand bg-brand/20"
                  : "border-white/15 bg-black/20"
              }`}
              onClick={() => setActiveMoveLayer(2)}
              data-testid="gym-logo-move-layer-2"
            >
              Mover capa 2
            </button>
            <button
              type="button"
              className={`min-h-touch rounded-md border px-3 text-xs ${
                activeMoveLayer === 3
                  ? "border-brand bg-brand/20"
                  : "border-white/15 bg-black/20"
              }`}
              onClick={() => setActiveMoveLayer(3)}
              data-testid="gym-logo-move-layer-3"
            >
              Mover capa 3
            </button>
          </div>
        </div>
      </div>

      <fieldset
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="gym-logo-palettes"
      >
        <legend className="px-1 font-display text-sm">Paleta</legend>
        <p className="mb-2 text-[11px] text-[var(--color-muted)]">
          Colores sugeridos para las tres capas.
        </p>
        <div className="flex flex-wrap gap-2">
          {LOGO_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              className="min-h-touch inline-flex items-center gap-2 rounded-md border border-white/15 bg-black/20 px-2 text-xs"
              onClick={() => onChange(applyPalette(spec, p.id))}
              data-testid={`gym-logo-palette-${p.id}`}
              title={p.label}
            >
              <span className="flex gap-0.5" aria-hidden>
                {p.colors.map((c) => (
                  <span
                    key={c}
                    className="h-4 w-4 rounded-sm border border-white/20"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>

      {LAYER_META.map((meta, idx) => {
        const index = idx as 0 | 1 | 2;
        const layer = spec.layers[index]!;
        const pool = silhouettesForLayer(meta.n);
        return (
          <fieldset
            key={meta.n}
            className="rounded-md border border-white/10 bg-white/5 p-3"
            data-testid={`gym-logo-layer-${meta.n}`}
            onFocusCapture={() => {
              if (meta.movable) setActiveMoveLayer(meta.n as 2 | 3);
            }}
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
                  onClick={() => {
                    patchLayer(index, {
                      sourceId: s.id,
                      imageUrl: null,
                    });
                    if (meta.movable) setActiveMoveLayer(meta.n as 2 | 3);
                  }}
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
            <div
              className={`mt-3 grid gap-3 ${
                meta.movable ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"
              }`}
            >
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-[var(--color-muted)]">Tamaño</span>
                <input
                  type="range"
                  min={LOGO_TRANSFORM.scaleMin}
                  max={LOGO_TRANSFORM.scaleMax}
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
              {meta.movable && (
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[var(--color-muted)]">Rotación</span>
                  <input
                    type="range"
                    min={LOGO_TRANSFORM.rotationMin}
                    max={LOGO_TRANSFORM.rotationMax}
                    step={1}
                    value={layer.rotation ?? 0}
                    onChange={(e) =>
                      patchLayer(index, { rotation: Number(e.target.value) })
                    }
                    data-testid={`gym-logo-rotation-${meta.n}`}
                  />
                </label>
              )}
            </div>
            {meta.movable && (
              <p
                className="mt-2 text-[11px] text-[var(--color-muted)]"
                data-testid={`gym-logo-offset-${meta.n}`}
              >
                Posición: {Math.round(layer.offsetX ?? 0)}%,{" "}
                {Math.round(layer.offsetY ?? 0)}%
              </p>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
