import { useMemo, useState } from "react";
import {
  SKILL_TREES,
  skillTreeNodeView,
  type SkillTreeDef,
} from "@boxing-manager/sim-core/skillTrees";
import { MOVE_LABELS } from "../../data/trainingLabels";

type Kind = "offense" | "defense";

function moveLabel(id: string): string {
  return MOVE_LABELS[id] ?? id.replace(/_/g, " ");
}

function learnedCount(tree: SkillTreeDef, skills: Record<string, number>): number {
  return tree.nodes.filter((node) => typeof skills[node.id] === "number").length;
}

function MoveRow({
  id,
  skills,
  root,
}: {
  id: string;
  skills: Record<string, number>;
  root: boolean;
}) {
  const view = skillTreeNodeView(id, skills);
  if (!view) return null;
  const progress = view.learned ? Math.floor(view.progress + 1e-9) : 0;
  const parentName = view.parent ? moveLabel(view.parent) : null;
  const status = !view.unlocked
    ? `Se abre con ${parentName} a ${view.unlockAt}`
    : view.learned
      ? `${progress} / 100`
      : "Listo para aprender";

  return (
    <li
      className={`rounded-md border px-3 py-2 ${
        !view.unlocked
          ? "border-white/10 bg-black/20 opacity-60"
          : view.learned
            ? "border-brand/40 bg-brand/10"
            : "border-amber-400/35 bg-amber-500/10"
      }`}
      data-testid={`skill-node-${id}`}
      data-unlocked={view.unlocked ? "1" : "0"}
      data-learned={view.learned ? "1" : "0"}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className={`min-w-0 truncate ${root ? "text-sm font-semibold" : "text-sm"}`}>
          {moveLabel(id)}
        </p>
        <p
          className="shrink-0 font-mono text-xs tabular-nums text-[var(--color-muted)]"
          data-testid={`skill-progress-${id}`}
        >
          {status}
        </p>
      </div>
      {view.learned && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-white/10" aria-hidden="true">
          <div
            className="h-full rounded bg-brand-light"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      )}
    </li>
  );
}

/** Family cards: the base move first, then its variants, with a level bar. */
export function BoxerMovesBoard({ skills }: { skills: Record<string, number> }) {
  const [kind, setKind] = useState<Kind>("offense");
  const trees = useMemo(
    () => SKILL_TREES.filter((tree) => tree.kind === kind),
    [kind],
  );
  const totals = useMemo(() => {
    const nodes = SKILL_TREES.flatMap((tree) => tree.nodes);
    const learned = nodes.filter((node) => typeof skills[node.id] === "number").length;
    return { learned, total: nodes.length };
  }, [skills]);

  return (
    <section
      className="flex flex-col gap-3"
      data-testid="boxer-moves-board"
      aria-labelledby="profile-moves-title"
    >
      <div>
        <h2 id="profile-moves-title" className="font-display text-lg">
          Movimientos
        </h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          {totals.learned} de {totals.total} aprendidos. Cada familia muestra el
          golpe base y las variantes que se abren al entrenarlo.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Tipo de movimiento"
        className="grid grid-cols-2 gap-1 rounded-md border border-white/10 bg-white/5 p-1"
      >
        {(
          [
            ["offense", "Ofensivos"],
            ["defense", "Defensivos"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={kind === id}
            data-testid={`moves-kind-${id}`}
            className={`touch-target rounded px-2 text-sm font-semibold ${
              kind === id ? "bg-brand text-white" : "text-white/70 hover:bg-white/10"
            }`}
            onClick={() => setKind(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {trees.map((tree) => {
          const learned = learnedCount(tree, skills);
          return (
            <article
              key={tree.id}
              className="rounded-md border border-white/10 bg-white/5 p-3"
              data-testid={`skill-tree-${tree.id}`}
            >
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base">{tree.label}</h3>
                <p className="text-xs tabular-nums text-[var(--color-muted)]">
                  {learned}/{tree.nodes.length}
                </p>
              </div>
              <ul className="flex flex-col gap-2">
                {tree.nodes.map((node) => (
                  <MoveRow
                    key={node.id}
                    id={node.id}
                    skills={skills}
                    root={!node.parent}
                  />
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
