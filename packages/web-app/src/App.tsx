import { useMemo, useState } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "./components/match/MatchPlayer";
import { RoundPreparation } from "./components/preparation/RoundPreparation";
import { RestScreen } from "./components/preparation/RestScreen";
import { Button } from "./components/common/Button";
import { useStorage } from "./hooks/useStorage";
import { isReduceVibration, setReduceVibration } from "./utils/haptic";

type Tab = "pelea" | "entrenar" | "perfil" | "ajustes";
type FightPhase = "prep" | "fight" | "rest";

const DEMO_EVENTS: GameEvent[] = [
  {
    type: "round_start",
    tick: 0,
    target: "match",
    data: { round: 1 },
    highlight: "phase",
    category: "phase",
  },
  {
    type: "punch_landed",
    tick: 40,
    target: "fighter2",
    data: { action: "Jab", damage: 8 },
    highlight: "none",
    category: "combat",
  },
  {
    type: "punch_blocked",
    tick: 80,
    target: "fighter1",
    data: {},
    highlight: "none",
    category: "combat",
  },
  {
    type: "punch_landed",
    tick: 120,
    target: "fighter2",
    data: { action: "Cross", damage: 18 },
    highlight: "major",
    category: "combat",
  },
  {
    type: "COUNTER_HIT",
    tick: 160,
    target: "fighter1",
    data: {},
    highlight: "critical",
    category: "combat",
  },
  {
    type: "KNOCKDOWN",
    tick: 200,
    target: "fighter2",
    data: {},
    highlight: "knockdown",
    category: "knockdown",
  },
  {
    type: "getup",
    tick: 240,
    target: "fighter2",
    data: { success: true },
    highlight: "getup",
    category: "getup",
  },
  {
    type: "round_end",
    tick: 300,
    target: "match",
    data: { round: 1 },
    highlight: "phase",
    category: "phase",
  },
];

const NAV: { id: Tab; label: string; mark: string }[] = [
  { id: "pelea", label: "Pelea", mark: "P" },
  { id: "entrenar", label: "Entrenar", mark: "E" },
  { id: "perfil", label: "Perfil", mark: "Yo" },
  { id: "ajustes", label: "Ajustes", mark: "···" },
];

export function App() {
  const [tab, setTab] = useState<Tab>("pelea");
  const [phase, setPhase] = useState<FightPhase>("prep");
  const [reduceVib, setReduceVib] = useState(() => isReduceVibration());
  const { ready, settings, updateSettings, backup } = useStorage();

  const restStats = useMemo(
    () => ({
      round: 1,
      fighterA: {
        name: "Tú",
        damageDealt: 42,
        punchesLanded: 18,
        punchesThrown: 40,
        knockdowns: 0,
      },
      fighterB: {
        name: "Rival",
        damageDealt: 35,
        punchesLanded: 14,
        punchesThrown: 38,
        knockdowns: 1,
      },
    }),
    [],
  );

  return (
    <div className="app-shell mx-auto max-w-lg lg:max-w-none">
      <header className="app-header">
        <div className="font-display text-xl tracking-wide text-brand">
          Boxing Manager
        </div>
        <div className="ml-auto text-xs text-[var(--color-muted)]">
          {ready ? "Local listo" : "Cargando…"}
        </div>
      </header>

      <nav className="app-nav order-last lg:order-none" aria-label="Principal">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${tab === item.id ? "nav-item-active" : ""}`}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-sm bg-white/10 font-display text-[10px] tracking-wide"
              aria-hidden
            >
              {item.mark}
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {tab === "pelea" && phase === "prep" && (
          <RoundPreparation
            onConfirm={() => {
              // Plan vacío permitido: DecisionEngine usa fallbacks de estilo/AI.
              // confirmed queda en preparationStore para el flujo de combate.
              setPhase("fight");
            }}
          />
        )}
        {tab === "pelea" && phase === "fight" && (
          <MatchPlayer
            eventLog={DEMO_EVENTS}
            onComplete={() => setPhase("rest")}
          />
        )}
        {tab === "pelea" && phase === "rest" && (
          <RestScreen
            stats={restStats}
            onNextRound={() => setPhase("prep")}
          />
        )}

        {tab === "entrenar" && (
          <section>
            <h1 className="font-display text-2xl">Entrenar</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              El planificador de entrenamiento llega en una épica posterior.
              Por ahora usa la app Django en /training/.
            </p>
          </section>
        )}

        {tab === "perfil" && (
          <section>
            <h1 className="font-display text-2xl">Perfil</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Boxeadores guardados en IndexedDB: listos para sync opcional.
            </p>
          </section>
        )}

        {tab === "ajustes" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl">Ajustes</h1>
            <label className="flex min-h-touch items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand"
                checked={reduceVib}
                onChange={async (e) => {
                  const v = e.target.checked;
                  setReduceVib(v);
                  setReduceVibration(v);
                  await updateSettings({ reduceVibration: v });
                }}
              />
              Reducir vibración
            </label>
            <p className="text-xs text-[var(--color-muted)]">
              Idioma: {settings?.locale ?? "es"} · PWA theme #d32f2f
            </p>
            <Button
              variant="secondary"
              onClick={async () => {
                const data = await backup();
                const blob = new Blob([JSON.stringify(data, null, 2)], {
                  type: "application/json",
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "boxing-manager-backup.json";
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Exportar backup JSON
            </Button>
          </section>
        )}
      </main>
    </div>
  );
}
