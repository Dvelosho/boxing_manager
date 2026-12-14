import { useId, useState, type ReactNode } from "react";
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
type SectionId = "templates" | FacePartKey;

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
      data-testid={
        id === "templates" ? "face-templates" : `face-part-${id}`
      }
    >
      <h3>
        <button
          type="button"
          className="flex min-h-touch w-full items-center gap-3 px-3 text-left"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          data-testid={
            id === "templates"
              ? "face-templates-toggle"
              : `face-part-${id}-toggle`
          }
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
        <div
          id={panelId}
          className="px-3 pb-3"
          data-testid={
            id === "templates" ? "face-templates-panel" : `face-part-${id}-panel`
          }
        >
          {children}
        </div>
      )}
    </section>
  );
}

function optionLabel(
  section: (typeof FACE_EDITOR_SECTIONS)[number],
  current: string,
): string {
  if (section.kind === "color") {
    return section.colors?.find((c) => c.id === current)?.label ?? current;
  }
  return section.parts?.find((p) => p.id === current)?.label ?? current;
}

export function BoxerFaceEditor({ value, onChange, compact = false }: Props) {
  const [ageFilter, setAgeFilter] = useState<AgeFilter>("todas");
  const [openSection, setOpenSection] = useState<SectionId | null>("templates");
  const templates =
    ageFilter === "todas"
      ? FACE_TEMPLATES
      : FACE_TEMPLATES.filter((t) => t.spec.age === ageFilter);
  const templateSummary =
    FACE_TEMPLATES.find((t) => t.id === value.template)?.label ?? "Personalizada";

  function patch(key: FacePartKey, id: string) {
    onChange({ ...value, [key]: id });
  }

  function toggleSection(id: SectionId) {
    setOpenSection((cur) => (cur === id ? null : id));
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

      <div className="flex flex-col gap-2" data-testid="face-details">
        <AccordionSection
          id="templates"
          title="Cara base"
          summary={templateSummary}
          open={openSection === "templates"}
          onToggle={() => toggleSection("templates")}
        >
          <p className="text-xs text-[var(--color-muted)]">
            Elige una cara y luego ajusta los detalles.
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-label="Filtrar por edad"
          >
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
        </AccordionSection>

        {FACE_EDITOR_SECTIONS.map((section) => {
          const current = value[section.key];
          return (
            <AccordionSection
              key={section.key}
              id={section.key}
              title={section.label}
              summary={optionLabel(section, current)}
              open={openSection === section.key}
              onToggle={() => toggleSection(section.key)}
            >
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
            </AccordionSection>
          );
        })}
      </div>
    </div>
  );
}
