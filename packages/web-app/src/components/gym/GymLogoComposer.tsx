import { ChangeEvent, PointerEvent, ReactNode, useId, useRef, useState } from "react";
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
  type LogoSilhouette,
} from "../../data/gymLogo";

type Props = {
  value: GymLogoSpec;
  onChange: (next: GymLogoSpec) => void;
};

type LayerNum = 1 | 2 | 3;
type MovableLayer = 2 | 3;
type SectionId = "paleta" | "capas" | "figuras" | "emblemas";

const LAYER_META: Record<LayerNum, { tab: string; hint: string }> = {
  1: { tab: "Base", hint: "Figura de fondo del escudo." },
  2: {
    tab: "Emblema",
    hint: "Arrastra el emblema en el escudo para moverlo.",
  },
  3: {
    tab: "Boxeo",
    hint: "Arrastra el acento de boxeo en el escudo para moverlo.",
  },
};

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

function SilhouetteThumb({ sil, color }: { sil: LogoSilhouette | undefined; color: string }) {
  return (
    <span
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-black/40"
      aria-hidden
    >
      {sil && sil.paths.length > 0 ? (
        <svg viewBox="0 0 100 100" className="h-9 w-9">
          {sil.paths.map((d, i) => (
            <path key={i} d={d} fill={color} />
          ))}
        </svg>
      ) : (
        <span className="text-[10px] text-[var(--color-muted)]">—</span>
      )}
    </span>
  );
}

/** Compact prev/next picker: small preview + name instead of a big grid. */
function SilhouetteCarousel({
  title,
  layerNum,
  layer,
  onSelect,
}: {
  title: string;
  layerNum: LayerNum;
  layer: GymLogoLayer;
  onSelect: (id: string) => void;
}) {
  const pool = silhouettesForLayer(layerNum);
  const index = layer.imageUrl
    ? -1
    : pool.findIndex((s) => s.id === layer.sourceId);
  const current = index >= 0 ? pool[index] : undefined;

  function step(delta: number) {
    const from = index >= 0 ? index : delta > 0 ? -1 : 0;
    const next = (from + delta + pool.length) % pool.length;
    onSelect(pool[next]!.id);
  }

  const arrowClass =
    "flex min-h-touch min-w-touch items-center justify-center rounded-md border border-white/15 bg-black/30 text-lg leading-none hover:border-brand/60 active:bg-brand/20";

  return (
    <div
      className="flex items-center gap-2 rounded-md border border-white/10 bg-black/20 p-1.5"
      role="group"
      aria-label={title}
      data-testid={`gym-logo-carousel-${layerNum}`}
    >
      <button
        type="button"
        className={arrowClass}
        onClick={() => step(-1)}
        aria-label={`${title}: anterior`}
        data-testid={`gym-logo-carousel-${layerNum}-prev`}
      >
        ‹
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {layer.imageUrl ? (
          <span className="flex h-11 w-11 shrink-0 overflow-hidden rounded-md border border-white/10 bg-black/40">
            <img src={layer.imageUrl} alt="" className="h-full w-full object-contain" />
          </span>
        ) : (
          <SilhouetteThumb sil={current} color={layer.color || "#fff"} />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] text-[var(--color-muted)]">{title}</p>
          <p
            className="truncate text-sm font-semibold"
            aria-live="polite"
            data-testid={`gym-logo-carousel-${layerNum}-name`}
          >
            {current?.label ?? "Imagen propia"}
          </p>
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-[var(--color-muted)]">
          {index >= 0 ? `${index + 1}/${pool.length}` : `–/${pool.length}`}
        </span>
      </div>
      <button
        type="button"
        className={arrowClass}
        onClick={() => step(1)}
        aria-label={`${title}: siguiente`}
        data-testid={`gym-logo-carousel-${layerNum}-next`}
      >
        ›
      </button>
    </div>
  );
}

function AccordionSection({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: SectionId;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = `${useId()}-panel`;
  return (
    <section
      className={`rounded-md border ${
        open ? "border-brand/50 bg-white/5" : "border-white/10 bg-white/[0.03]"
      }`}
      data-testid={`gym-logo-section-${id}`}
    >
      <h3>
        <button
          type="button"
          className="flex min-h-touch w-full items-center gap-3 px-3 text-left"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          data-testid={`gym-logo-section-${id}-toggle`}
        >
          <span className="font-display text-sm">{title}</span>
          <span className="ml-auto truncate text-xs text-[var(--color-muted)]">
            {summary}
          </span>
          <span
            className={`shrink-0 text-xs transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          >
            ▾
          </span>
        </button>
      </h3>
      {open && (
        <div id={panelId} className="px-3 pb-3" data-testid={`gym-logo-panel-${id}`}>
          {children}
        </div>
      )}
    </section>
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

function silhouetteName(layer: GymLogoLayer): string {
  if (layer.imageUrl) return "Imagen propia";
  return findSilhouette(layer.sourceId)?.label ?? "Vacío";
}

export function GymLogoComposer({ value, onChange }: Props) {
  const spec = normalizeGymLogo(value.layers?.length === 3 ? value : emptyGymLogo());
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [activeMoveLayer, setActiveMoveLayer] = useState<MovableLayer>(2);
  const [editLayer, setEditLayer] = useState<LayerNum>(2);
  const [openSection, setOpenSection] = useState<SectionId | null>("paleta");

  function toggleSection(id: SectionId) {
    setOpenSection((cur) => (cur === id ? null : id));
  }

  function focusLayer(n: LayerNum) {
    setEditLayer(n);
    if (n !== 1) setActiveMoveLayer(n);
  }

  function patchLayer(index: 0 | 1 | 2, patch: Partial<GymLogoLayer>) {
    const layers = [...spec.layers] as GymLogoSpec["layers"];
    layers[index] = { ...layers[index]!, ...patch };
    onChange({ layers });
  }

  function selectSilhouette(n: LayerNum, id: string) {
    patchLayer((n - 1) as 0 | 1 | 2, { sourceId: id, imageUrl: null });
    if (n !== 1) focusLayer(n);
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

  const activePalette = LOGO_PALETTES.find((p) =>
    p.colors.every(
      (c, i) => c.toLowerCase() === (spec.layers[i]?.color ?? "").toLowerCase(),
    ),
  );
  const moveLayer = spec.layers[activeMoveLayer - 1]!;
  const editIndex = (editLayer - 1) as 0 | 1 | 2;
  const edited = spec.layers[editIndex]!;
  const chipClass = (active: boolean) =>
    `min-h-touch rounded-md border px-3 text-xs ${
      active ? "border-brand bg-brand/20" : "border-white/15 bg-black/20"
    }`;

  return (
    <div className="flex flex-col gap-3" data-testid="gym-logo-composer">
      <div className="sticky top-0 z-10 -mx-4 flex flex-col items-center gap-2 bg-[var(--color-bg)]/95 px-4 pb-2 pt-2 backdrop-blur">
        <div
          ref={previewRef}
          className="relative aspect-square w-[min(72vw,18rem)] overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-black/50 to-black/80 shadow-lg"
          data-testid="gym-logo-preview"
          aria-label="Vista previa del escudo"
        >
          {spec.layers.map((layer, i) => {
            const layerNum = (i + 1) as LayerNum;
            const movable = layerNum !== 1 && activeMoveLayer === layerNum;
            return (
              <LayerVisual
                key={i}
                layer={layer}
                interactive={movable}
                testId={layerNum !== 1 ? `gym-logo-drag-layer-${layerNum}` : undefined}
                onPointerDown={
                  movable ? (e) => beginDrag((layerNum - 1) as 1 | 2, e) : undefined
                }
                onPointerMove={movable ? moveDrag : undefined}
                onPointerUp={movable ? endDrag : undefined}
              />
            );
          })}
        </div>
        <div
          className="flex flex-wrap items-center justify-center gap-2"
          data-testid="gym-logo-move-layer"
          role="group"
          aria-label="Capa a mover"
        >
          <span className="text-xs text-[var(--color-muted)]">Arrastrar:</span>
          {([2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              className={chipClass(activeMoveLayer === n)}
              aria-pressed={activeMoveLayer === n}
              onClick={() => focusLayer(n)}
              data-testid={`gym-logo-move-layer-${n}`}
            >
              Capa {n} · {LAYER_META[n].tab}
            </button>
          ))}
          <span
            className="text-[11px] tabular-nums text-[var(--color-muted)]"
            data-testid={`gym-logo-offset-${activeMoveLayer}`}
          >
            Posición: {Math.round(moveLayer.offsetX ?? 0)}%,{" "}
            {Math.round(moveLayer.offsetY ?? 0)}%
          </span>
        </div>
      </div>

      <AccordionSection
        id="paleta"
        title="Paleta de colores"
        summary={activePalette?.label ?? "Personalizada"}
        open={openSection === "paleta"}
        onToggle={() => toggleSection("paleta")}
      >
        <div className="flex flex-wrap gap-2" data-testid="gym-logo-palettes">
          {LOGO_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`min-h-touch inline-flex items-center gap-2 rounded-md border px-2 text-xs ${
                activePalette?.id === p.id
                  ? "border-brand bg-brand/20"
                  : "border-white/15 bg-black/20"
              }`}
              aria-pressed={activePalette?.id === p.id}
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
      </AccordionSection>

      <AccordionSection
        id="capas"
        title="Capas"
        summary={`Capa ${editLayer} · ${LAYER_META[editLayer].tab}`}
        open={openSection === "capas"}
        onToggle={() => toggleSection("capas")}
      >
        <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Capa a editar">
          {([1, 2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={editLayer === n}
              className={chipClass(editLayer === n)}
              onClick={() => focusLayer(n)}
              data-testid={`gym-logo-layer-tab-${n}`}
            >
              {n} · {LAYER_META[n].tab}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-col gap-3" data-testid={`gym-logo-layer-${editLayer}`}>
          <p className="text-[11px] text-[var(--color-muted)]">
            {silhouetteName(edited)} · {LAYER_META[editLayer].hint}
          </p>
          <div className="grid grid-cols-[3rem_1fr] items-center gap-x-3 gap-y-2 text-xs">
            <label htmlFor={`gym-logo-color-${editLayer}`} className="text-[var(--color-muted)]">
              Color
            </label>
            <input
              id={`gym-logo-color-${editLayer}`}
              type="color"
              value={edited.color || "#ffffff"}
              onChange={(e) => patchLayer(editIndex, { color: e.target.value })}
              className="h-9 w-full cursor-pointer rounded-md border border-white/15 bg-transparent"
              data-testid={`gym-logo-color-${editLayer}`}
            />
            <label htmlFor={`gym-logo-scale-${editLayer}`} className="text-[var(--color-muted)]">
              Tamaño
            </label>
            <input
              id={`gym-logo-scale-${editLayer}`}
              type="range"
              min={LOGO_TRANSFORM.scaleMin}
              max={LOGO_TRANSFORM.scaleMax}
              step={0.05}
              value={edited.scale}
              onChange={(e) => patchLayer(editIndex, { scale: Number(e.target.value) })}
              data-testid={`gym-logo-scale-${editLayer}`}
            />
            {editLayer !== 1 && (
              <>
                <label
                  htmlFor={`gym-logo-rotation-${editLayer}`}
                  className="text-[var(--color-muted)]"
                >
                  Giro
                </label>
                <input
                  id={`gym-logo-rotation-${editLayer}`}
                  type="range"
                  min={LOGO_TRANSFORM.rotationMin}
                  max={LOGO_TRANSFORM.rotationMax}
                  step={1}
                  value={edited.rotation ?? 0}
                  onChange={(e) =>
                    patchLayer(editIndex, { rotation: Number(e.target.value) })
                  }
                  data-testid={`gym-logo-rotation-${editLayer}`}
                />
              </>
            )}
          </div>
          <label className="min-h-touch inline-flex cursor-pointer items-center justify-center rounded-md border border-dashed border-white/25 px-3 text-xs">
            Subir imagen para la capa {editLayer}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void onUpload(editIndex, e)}
              data-testid={`gym-logo-upload-${editLayer}`}
            />
          </label>
        </div>
      </AccordionSection>

      <AccordionSection
        id="figuras"
        title="Figuras"
        summary={silhouetteName(spec.layers[0]!)}
        open={openSection === "figuras"}
        onToggle={() => toggleSection("figuras")}
      >
        <SilhouetteCarousel
          title="Figura base (capa 1)"
          layerNum={1}
          layer={spec.layers[0]!}
          onSelect={(id) => selectSilhouette(1, id)}
        />
      </AccordionSection>

      <AccordionSection
        id="emblemas"
        title="Emblemas"
        summary={`${silhouetteName(spec.layers[1]!)} · ${silhouetteName(spec.layers[2]!)}`}
        open={openSection === "emblemas"}
        onToggle={() => toggleSection("emblemas")}
      >
        <div className="flex flex-col gap-2">
          <SilhouetteCarousel
            title="Emblema (capa 2)"
            layerNum={2}
            layer={spec.layers[1]!}
            onSelect={(id) => selectSilhouette(2, id)}
          />
          <SilhouetteCarousel
            title="Acento de boxeo (capa 3)"
            layerNum={3}
            layer={spec.layers[2]!}
            onSelect={(id) => selectSilhouette(3, id)}
          />
        </div>
      </AccordionSection>
    </div>
  );
}
