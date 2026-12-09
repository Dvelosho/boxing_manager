import {
  FACE_EDITOR_SECTIONS,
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

export function BoxerFaceEditor({ value, onChange, compact = false }: Props) {
  function patch(key: FacePartKey, id: string) {
    onChange({ ...value, [key]: id });
  }

  return (
    <div
      className="flex flex-col gap-3"
      data-testid="boxer-face-editor"
    >
      <div className="flex flex-col items-center gap-2">
        <BoxerFacePortrait face={value} size={compact ? "sm" : "md"} />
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

      <div className="flex flex-col gap-3">
        {FACE_EDITOR_SECTIONS.map((section) => {
          const options =
            section.kind === "color" ? section.colors! : section.parts!;
          const current = value[section.key];
          return (
            <fieldset
              key={section.key}
              className="rounded-md border border-white/10 bg-white/5 p-3"
              data-testid={`face-part-${section.key}`}
            >
              <legend className="px-1 text-sm font-semibold">{section.label}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {options.map((opt) => {
                  const selected = current === opt.id;
                  const swatch =
                    section.kind === "color" && "hex" in opt
                      ? (opt as { hex: string }).hex
                      : null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`inline-flex min-h-touch min-w-touch items-center gap-1.5 rounded-md border px-3 text-xs ${
                        selected
                          ? "border-brand bg-brand/20"
                          : "border-white/15 bg-black/20"
                      }`}
                      aria-pressed={selected}
                      onClick={() => patch(section.key, opt.id)}
                      data-testid={`face-option-${section.key}-${opt.id}`}
                    >
                      {swatch ? (
                        <span
                          className="inline-block h-4 w-4 shrink-0 rounded-full border border-white/30"
                          style={{ backgroundColor: swatch }}
                          aria-hidden
                        />
                      ) : null}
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
