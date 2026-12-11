import { useState } from "react";
import {
  FACE_EDITOR_SECTIONS,
  FACE_TEMPLATES,
  FACE_TEMPLATE_AGE_FILTERS,
  faceFromTemplate,
  randomFace,
  type BoxerFaceSpec,
  type FacePartKey,
} from "../../data/boxerFaces";
import { Button } from "../common/Button";
import { BoxerFacePortrait } from "./BoxerFacePortrait";

type Props = {
  value: BoxerFaceSpec;
  onChange: (next: BoxerFaceSpec) => void;
  /** Smaller preview for cards/modals. */
  compact?: boolean;
};

type AgeFilter = (typeof FACE_TEMPLATE_AGE_FILTERS)[number]["id"];

export function BoxerFaceEditor({ value, onChange, compact = false }: Props) {
  const [ageFilter, setAgeFilter] = useState<AgeFilter>("todas");
  const templates =
    ageFilter === "todas"
      ? FACE_TEMPLATES
      : FACE_TEMPLATES.filter((t) => t.spec.age === ageFilter);

  function patch(key: FacePartKey, id: string) {
    onChange({ ...value, [key]: id });
  }

  return (
    <div className="flex flex-col gap-3" data-testid="boxer-face-editor">
      <div className="flex flex-col items-center gap-2">
        <BoxerFacePortrait face={value} size={compact ? "lg" : "xl"} />
        <Button
          type="button"
          variant="secondary"
          className="!min-h-touch"
          onClick={() => onChange(randomFace(value))}
          data-testid="boxer-face-random"
          aria-label="Cara aleatoria"
        >
          Aleatorio
        </Button>
      </div>

      <fieldset
        className="min-w-0 rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="face-templates"
      >
        <legend className="px-1 text-sm font-semibold">Cara base</legend>
        <p className="text-xs text-[var(--color-muted)]">
          Elige una cara y luego ajusta los detalles.
        </p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filtrar por edad">
          {FACE_TEMPLATE_AGE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`min-h-touch rounded-full border px-3 text-xs ${
                ageFilter === f.id
                  ? "border-brand bg-brand/20"
                  : "border-white/15 bg-black/20"
              }`}
              aria-pressed={ageFilter === f.id}
              onClick={() => setAgeFilter(f.id)}
              data-testid={`face-template-filter-${f.id}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div
          className="-mx-1 mt-2 grid auto-cols-[76px] grid-flow-col grid-rows-2 gap-2 overflow-x-auto px-1 pb-2"
          data-testid="face-template-grid"
        >
          {templates.map((t) => {
            const selected = value.template === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`flex flex-col items-center gap-1 rounded-md border p-1.5 ${
                  selected
                    ? "border-brand bg-brand/20"
                    : "border-white/10 bg-black/20"
                }`}
                aria-pressed={selected}
                aria-label={t.label}
                onClick={() => onChange(faceFromTemplate(t.id))}
                data-testid={`face-template-${t.id}`}
              >
                <BoxerFacePortrait
                  face={t.spec}
                  size="thumb"
                  testId={`face-template-preview-${t.id}`}
                />
                <span className="line-clamp-1 text-[10px] leading-tight">
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3" data-testid="face-details">
        {FACE_EDITOR_SECTIONS.map((section) => {
          const current = value[section.key];
          return (
            <fieldset
              key={section.key}
              className="rounded-md border border-white/10 bg-white/5 p-3"
              data-testid={`face-part-${section.key}`}
            >
              <legend className="px-1 text-sm font-semibold">{section.label}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {section.kind === "color"
                  ? section.colors!.map((opt) => {
                      const selected = current === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`inline-flex min-h-touch min-w-touch items-center justify-center rounded-full border-2 ${
                            selected ? "border-brand" : "border-transparent"
                          }`}
                          aria-pressed={selected}
                          aria-label={opt.label}
                          title={opt.label}
                          onClick={() => patch(section.key, opt.id)}
                          data-testid={`face-option-${section.key}-${opt.id}`}
                        >
                          <span
                            className="inline-block h-8 w-8 rounded-full border border-white/30"
                            style={{ backgroundColor: opt.hex }}
                            aria-hidden
                          />
                        </button>
                      );
                    })
                  : section.parts!.map((opt) => {
                      const selected = current === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`inline-flex min-h-touch items-center rounded-md border px-3 text-xs ${
                            selected
                              ? "border-brand bg-brand/20"
                              : "border-white/15 bg-black/20"
                          }`}
                          aria-pressed={selected}
                          onClick={() => patch(section.key, opt.id)}
                          data-testid={`face-option-${section.key}-${opt.id}`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
              </div>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
