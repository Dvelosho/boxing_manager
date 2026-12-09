import {
  SKILL_TREES,
  TREE_UNLOCK_THRESHOLD,
  skillTreeChildren,
  skillTreeNodeView,
  type SkillTreeDef,
} from "@boxing-manager/sim-core/skillTrees";
import { MOVE_LABELS } from "../../data/trainingLabels";

type Props = {
  skills: Record<string, number>;
};

function humanize(id: string): string {
  const s = id.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function nodeLabel(id: string): string {
  return MOVE_LABELS[id] ?? humanize(id);
}

function TreeBranch({
  tree,
  nodeId,
  skills,
  depth,
}: {
  tree: SkillTreeDef;
  nodeId: string;
  skills: Record<string, number>;
  depth: number;
}) {
  const view = skillTreeNodeView(nodeId, skills);
  if (!view) return null;
  const children = skillTreeChildren(nodeId);
  const locked = !view.unlocked;
  const progress = view.learned
    ? Math.floor(view.progress + 1e-9)
    : 0;

  return (
    <li className="flex flex-col gap-2">
      <div
        data-testid={`skill-node-${nodeId}`}
        data-unlocked={view.unlocked ? "1" : "0"}
        data-learned={view.learned ? "1" : "0"}
        className={`rounded-md border px-3 py-2 ${
          locked
            ? "border-white/10 bg-black/20 opacity-55"
            : view.learned
              ? "border-brand/50 bg-brand/15"
              : "border-amber-400/40 bg-amber-500/10"
        }`}
        style={{ marginLeft: depth * 12 }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{nodeLabel(nodeId)}</p>
            {depth === 0 && (
              <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                {tree.kind === "offense" ? "Ofensivo" : "Defensivo"} · raíz
              </p>
            )}
            {locked && view.reason && (
              <p className="text-xs text-[var(--color-muted)]">{view.reason}</p>
            )}
            {!locked && !view.learned && (
              <p className="text-xs text-amber-200">Listo para aprender</p>
            )}
          </div>
          <p
            className="shrink-0 font-mono text-sm tabular-nums"
            data-testid={`skill-progress-${nodeId}`}
          >
            {locked
              ? "—"
              : view.learned
                ? `${progress} / ${TREE_UNLOCK_THRESHOLD}`
                : `0 / ${TREE_UNLOCK_THRESHOLD}`}
          </p>
        </div>
      </div>
      {children.length > 0 && (
        <ul className="flex flex-col gap-2">
          {children.map((childId) => (
            <TreeBranch
              key={childId}
              tree={tree}
              nodeId={childId}
              skills={skills}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SkillTreesPanel({ skills }: Props) {
  const offense = SKILL_TREES.filter((t) => t.kind === "offense");
  const defense = SKILL_TREES.filter((t) => t.kind === "defense");

  return (
    <div className="flex flex-col gap-4" data-testid="skill-trees-panel">
      <p className="text-xs text-[var(--color-muted)]">
        Completa el padre a {TREE_UNLOCK_THRESHOLD} para desbloquear variantes.
        Los nodos bloqueados no se pueden entrenar.
      </p>
      <section aria-labelledby="trees-offense-title" className="flex flex-col gap-3">
        <h3 id="trees-offense-title" className="font-display text-base">
          Ofensivos
        </h3>
        <div className="flex flex-col gap-4">
          {offense.map((tree) => (
            <article
              key={tree.id}
              className="rounded-md border border-white/10 bg-white/5 p-3"
              data-testid={`skill-tree-${tree.id}`}
            >
              <h4 className="mb-2 font-display text-lg">{tree.label}</h4>
              <ul className="flex flex-col gap-2">
                <TreeBranch
                  tree={tree}
                  nodeId={tree.root}
                  skills={skills}
                  depth={0}
                />
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="trees-defense-title" className="flex flex-col gap-3">
        <h3 id="trees-defense-title" className="font-display text-base">
          Defensivos
        </h3>
        <div className="flex flex-col gap-4">
          {defense.map((tree) => (
            <article
              key={tree.id}
              className="rounded-md border border-white/10 bg-white/5 p-3"
              data-testid={`skill-tree-${tree.id}`}
            >
              <h4 className="mb-2 font-display text-lg">{tree.label}</h4>
              <ul className="flex flex-col gap-2">
                <TreeBranch
                  tree={tree}
                  nodeId={tree.root}
                  skills={skills}
                  depth={0}
                />
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
