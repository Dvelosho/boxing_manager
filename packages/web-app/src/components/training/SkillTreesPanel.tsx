import {
  SKILL_TREES,
  TREE_UNLOCK_THRESHOLD,
  skillTreeChildren,
  skillTreeNodeView,
  type SkillTreeDef,
} from "@boxing-manager/sim-core/skillTrees";
import { MOVE_LABELS } from "../../data/trainingLabels";
import { useSessionCollapse } from "../../hooks/useSessionCollapse";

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

function collectTreeNodeIds(rootId: string): string[] {
  const out: string[] = [rootId];
  for (const child of skillTreeChildren(rootId)) {
    out.push(...collectTreeNodeIds(child));
  }
  return out;
}

function TreeBranch({
  tree,
  nodeId,
  skills,
  depth,
  isCollapsed,
  onToggle,
}: {
  tree: SkillTreeDef;
  nodeId: string;
  skills: Record<string, number>;
  depth: number;
  isCollapsed: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  const view = skillTreeNodeView(nodeId, skills);
  if (!view) return null;
  const children = skillTreeChildren(nodeId);
  const locked = !view.unlocked;
  const progress = view.learned
    ? Math.floor(view.progress + 1e-9)
    : 0;
  const collapseId = `move:${nodeId}`;
  const collapsed = isCollapsed(collapseId);

  return (
    <li className="flex flex-col gap-2">
      <div
        data-testid={`skill-node-${nodeId}`}
        data-unlocked={view.unlocked ? "1" : "0"}
        data-learned={view.learned ? "1" : "0"}
        data-collapsed={collapsed ? "1" : "0"}
        className={`rounded-md border px-3 py-2 ${
          locked
            ? "border-white/10 bg-black/20 opacity-55"
            : view.learned
              ? "border-brand/50 bg-brand/15"
              : "border-amber-400/40 bg-amber-500/10"
        }`}
        style={{ marginLeft: depth * 12 }}
      >
        <button
          type="button"
          className="flex min-h-touch w-full items-start justify-between gap-2 text-left"
          onClick={() => onToggle(collapseId)}
          aria-expanded={!collapsed}
          data-testid={`collapse-move-${nodeId}`}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{nodeLabel(nodeId)}</p>
            {!collapsed && depth === 0 && (
              <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                {tree.kind === "offense" ? "Ofensivo" : "Defensivo"} · raíz
              </p>
            )}
            {!collapsed && locked && view.reason && (
              <p className="text-xs text-[var(--color-muted)]">{view.reason}</p>
            )}
            {!collapsed && !locked && !view.learned && (
              <p className="text-xs text-amber-200">Listo para aprender</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!collapsed && (
              <p
                className="font-mono text-sm tabular-nums"
                data-testid={`skill-progress-${nodeId}`}
              >
                {locked
                  ? "—"
                  : view.learned
                    ? `${progress} / ${TREE_UNLOCK_THRESHOLD}`
                    : `0 / ${TREE_UNLOCK_THRESHOLD}`}
              </p>
            )}
            <span className="text-xs text-[var(--color-muted)]" aria-hidden>
              {collapsed ? "▸" : "▾"}
            </span>
          </div>
        </button>
      </div>
      {!collapsed && children.length > 0 && (
        <ul className="flex flex-col gap-2">
          {children.map((childId) => (
            <TreeBranch
              key={childId}
              tree={tree}
              nodeId={childId}
              skills={skills}
              depth={depth + 1}
              isCollapsed={(id) => isCollapsed(id)}
              onToggle={onToggle}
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
  const { isCollapsed, toggle, collapseMany, expandMany, setAll } =
    useSessionCollapse("profile-skills");

  const offenseIds = offense.flatMap((t) =>
    collectTreeNodeIds(t.root).map((id) => `move:${id}`),
  );
  const defenseIds = defense.flatMap((t) =>
    collectTreeNodeIds(t.root).map((id) => `move:${id}`),
  );
  const allMoveIds = [...offenseIds, ...defenseIds];

  const offenseCollapsed = offenseIds.length > 0 && offenseIds.every(isCollapsed);
  const defenseCollapsed = defenseIds.length > 0 && defenseIds.every(isCollapsed);
  const allCollapsed = allMoveIds.length > 0 && allMoveIds.every(isCollapsed);

  return (
    <div className="flex flex-col gap-4" data-testid="skill-trees-panel">
      <p className="text-xs text-[var(--color-muted)]">
        Completa el padre a {TREE_UNLOCK_THRESHOLD} para desbloquear variantes.
        Los nodos bloqueados no se pueden entrenar.
      </p>
      <div className="flex flex-wrap gap-2" data-testid="skill-collapse-controls">
        <button
          type="button"
          className="touch-target rounded-md border border-white/15 bg-white/5 px-3 text-xs font-semibold"
          data-testid="collapse-offense-group"
          onClick={() =>
            offenseCollapsed ? expandMany(offenseIds) : collapseMany(offenseIds)
          }
        >
          {offenseCollapsed ? "Expandir ofensivos" : "Minimizar ofensivos"}
        </button>
        <button
          type="button"
          className="touch-target rounded-md border border-white/15 bg-white/5 px-3 text-xs font-semibold"
          data-testid="collapse-defense-group"
          onClick={() =>
            defenseCollapsed ? expandMany(defenseIds) : collapseMany(defenseIds)
          }
        >
          {defenseCollapsed ? "Expandir defensivos" : "Minimizar defensivos"}
        </button>
        <button
          type="button"
          className="touch-target rounded-md border border-white/15 bg-white/5 px-3 text-xs font-semibold"
          data-testid="collapse-all-moves"
          onClick={() => setAll(allMoveIds, !allCollapsed)}
        >
          {allCollapsed ? "Expandir todo" : "Minimizar todo"}
        </button>
      </div>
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
                  isCollapsed={isCollapsed}
                  onToggle={toggle}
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
                  isCollapsed={isCollapsed}
                  onToggle={toggle}
                />
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
