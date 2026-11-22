import { useEffect, useMemo, useState } from "react";
import { confirmPreCombat, fetchPreCombat } from "../preCombatApi";
import type {
  NetModifiers,
  PreCombatBoxerSlot,
  PreCombatConfig,
  PreCombatPayload,
} from "../preCombatTypes";
import type { GolpeCard, GuardiaCard, PosturaCard } from "../boxerTypes";

type Props = {
  matchId: number;
};

type Status = "loading" | "ready" | "error" | "auth" | "not_found";

function pctLabel(n: number): string {
  const rounded = Math.round(n);
  return `${rounded >= 0 ? "+" : ""}${rounded}%`;
}

function computeNetClient(
  guardias: GuardiaCard[],
  posturas: PosturaCard[],
  guardiaId: number | null,
  posturaId: number | null,
): NetModifiers | null {
  const g = guardias.find((x) => x.id === guardiaId);
  const p = posturas.find((x) => x.id === posturaId);
  if (!g || !p) return null;
  let d = 100;
  let v = 100;
  let df = 100;
  for (const source of [g, p]) {
    d *= 1 + source.bonificacion_daño - source.penalizacion_daño;
    v *= 1 + source.bonificacion_velocidad - source.penalizacion_velocidad;
    df *= 1 + source.bonificacion_defensa - source.penalizacion_defensa;
  }
  return {
    daño_pct: Math.round((d - 100) * 100) / 100,
    velocidad_pct: Math.round((v - 100) * 100) / 100,
    defensa_pct: Math.round((df - 100) * 100) / 100,
    daño_factor: Math.round((d / 100) * 10000) / 10000,
    velocidad_factor: Math.round((v / 100) * 10000) / 10000,
    defensa_factor: Math.round((df / 100) * 10000) / 10000,
    summary: `Daño ${pctLabel(d - 100)} · Velocidad ${pctLabel(v - 100)} · Defensa ${pctLabel(df - 100)}`,
  };
}

function LockedView({ config, boxerName }: { config: PreCombatConfig; boxerName: string }) {
  return (
    <div className="pc-locked">
      <p className="pc-locked__badge">Confirmado · inmutable</p>
      <h3>{boxerName}</h3>
      <ul className="pc-locked__list">
        <li>
          <strong>Guardia:</strong> {config.guardia_elegida.nombre}
        </li>
        <li>
          <strong>Postura:</strong> {config.postura_elegida.nombre}
        </li>
        <li>
          <strong>Golpes:</strong>{" "}
          {[config.golpe_1?.nombre, config.golpe_2?.nombre].filter(Boolean).join(" + ")}
        </li>
      </ul>
      <p className="pc-net pc-net--locked">{config.net_modifiers.summary}</p>
    </div>
  );
}

function SetupForm({
  matchId,
  slot,
  catalog,
  onConfirmed,
}: {
  matchId: number;
  slot: PreCombatBoxerSlot;
  catalog: PreCombatPayload["catalog"];
  onConfirmed: (cfg: PreCombatConfig) => void;
}) {
  const [guardia, setGuardia] = useState<number | null>(
    slot.defaults.guardia_actual_id,
  );
  const [postura, setPostura] = useState<number | null>(
    slot.defaults.postura_actual_id,
  );
  const [golpe1, setGolpe1] = useState<number | null>(slot.defaults.golpe_1_id);
  const [golpe2, setGolpe2] = useState<number | null>(slot.defaults.golpe_2_id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const net = useMemo(
    () => computeNetClient(catalog.guardias, catalog.posturas, guardia, postura),
    [catalog.guardias, catalog.posturas, guardia, postura],
  );

  function pickGolpe(id: number) {
    if (golpe1 === id) {
      setGolpe1(golpe2);
      setGolpe2(null);
      return;
    }
    if (golpe2 === id) {
      setGolpe2(null);
      return;
    }
    if (golpe1 == null) {
      setGolpe1(id);
      return;
    }
    if (golpe2 == null) {
      setGolpe2(id);
      return;
    }
    setGolpe1(golpe2);
    setGolpe2(id);
  }

  async function handleConfirm() {
    if (guardia == null || postura == null || golpe1 == null || golpe2 == null) {
      setError("Elige 1 guardia, 1 postura y 2 golpes distintos.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const cfg = await confirmPreCombat(matchId, {
        boxeador_id: slot.id,
        guardia_elegida_id: guardia,
        postura_elegida_id: postura,
        golpe_1_id: golpe1,
        golpe_2_id: golpe2,
      });
      onConfirmed(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo confirmar.");
    } finally {
      setSaving(false);
    }
  }

  const canConfirm =
    guardia != null && postura != null && golpe1 != null && golpe2 != null && golpe1 !== golpe2;

  return (
    <div className="pc-form">
      <h3>Preparación — {slot.display_name}</h3>

      <div className="pc-block">
        <h4>Guardia</h4>
        <div className="pc-card-grid" role="radiogroup" aria-label="Guardia">
          {catalog.guardias.map((card) => (
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={guardia === card.id}
              className={`pc-card${guardia === card.id ? " pc-card--selected" : ""}`}
              onClick={() => setGuardia(card.id)}
            >
              <strong>{card.nombre}</strong>
              <span>{card.mods_summary}</span>
              {card.descripcion ? (
                <span className="pc-muted">{card.descripcion}</span>
              ) : null}
              {card.descripcion_ventajas ? (
                <span className="pc-muted">{card.descripcion_ventajas}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="pc-block">
        <h4>Postura</h4>
        <div className="pc-card-grid" role="radiogroup" aria-label="Postura">
          {catalog.posturas.map((card) => (
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={postura === card.id}
              className={`pc-card${postura === card.id ? " pc-card--selected" : ""}`}
              onClick={() => setPostura(card.id)}
            >
              <strong>{card.nombre}</strong>
              <span>{card.mods_summary}</span>
              {card.descripcion ? (
                <span className="pc-muted">{card.descripcion}</span>
              ) : null}
              {card.descripcion_ventajas ? (
                <span className="pc-muted">{card.descripcion_ventajas}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="pc-block">
        <h4>
          Golpes{" "}
          <span className="pc-muted">
            ({[golpe1, golpe2].filter((x) => x != null).length}/2)
          </span>
        </h4>
        <div className="pc-card-grid" role="group" aria-label="Golpes">
          {catalog.golpes.map((card: GolpeCard) => {
            const order =
              golpe1 === card.id ? 1 : golpe2 === card.id ? 2 : 0;
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={order > 0}
                className={`pc-card${order > 0 ? " pc-card--selected" : ""}`}
                onClick={() => pickGolpe(card.id)}
              >
                <strong>
                  {order > 0 ? `${order}. ` : ""}
                  {card.nombre}
                </strong>
                <span>
                  Energía {card.costo_energia} · Daño {card.daño_base}
                </span>
                {card.descripcion ? (
                  <span className="pc-muted">{card.descripcion}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pc-net" aria-live="polite">
        <h4>Resumen de modificadores</h4>
        {net ? (
          <>
            <p className="pc-net__summary">{net.summary}</p>
            <ul className="pc-net__bars">
              <li>
                Daño <strong>{pctLabel(net.daño_pct)}</strong>
              </li>
              <li>
                Velocidad <strong>{pctLabel(net.velocidad_pct)}</strong>
              </li>
              <li>
                Defensa <strong>{pctLabel(net.defensa_pct)}</strong>
              </li>
            </ul>
          </>
        ) : (
          <p className="pc-muted">Selecciona guardia y postura para ver el neto.</p>
        )}
      </div>

      <div className="pc-actions">
        <button
          type="button"
          className="pc-btn"
          disabled={saving || !canConfirm}
          onClick={() => void handleConfirm()}
        >
          {saving ? "Confirmando…" : "Confirmar (no se puede cambiar)"}
        </button>
        {error ? <p className="pc-err">{error}</p> : null}
      </div>
    </div>
  );
}

export function PreCombatSetupApp({ matchId }: Props) {
  const [payload, setPayload] = useState<PreCombatPayload | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [activeBoxerId, setActiveBoxerId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetchPreCombat(matchId)
      .then((data) => {
        if (cancelled) return;
        setPayload(data);
        setActiveBoxerId(data.boxers[0]?.id ?? null);
        setStatus("ready");
      })
      .catch((err: Error) => {
        if (cancelled) return;
        if (err.message === "auth") setStatus("auth");
        else if (err.message === "not_found") setStatus("not_found");
        else setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  if (status === "auth") {
    return (
      <div className="pc-island pc-island--msg">
        <p>
          Sesión requerida. <a href="/accounts/login/">Inicia sesión</a>.
        </p>
      </div>
    );
  }
  if (status === "not_found") {
    return (
      <div className="pc-island pc-island--msg">
        <p>Combate no encontrado.</p>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="pc-island pc-island--msg">
        <p>No se pudo cargar la preparación.</p>
      </div>
    );
  }
  if (!payload || status === "loading") {
    return (
      <div className="pc-island pc-island--msg" aria-busy="true">
        <p>Cargando preparación…</p>
      </div>
    );
  }

  if (!payload.match.is_pending) {
    return (
      <div className="pc-island pc-island--msg">
        <p>Este combate ya no admite configuración previa.</p>
        <p>
          <a href={payload.match.detail_url}>Volver al combate</a>
        </p>
      </div>
    );
  }

  if (!payload.boxers.length) {
    return (
      <div className="pc-island pc-island--msg">
        <p>No gestionas ningún boxer en este combate.</p>
      </div>
    );
  }

  const active =
    payload.boxers.find((b) => b.id === activeBoxerId) ?? payload.boxers[0];

  return (
    <div className="pc-island">
      <header className="pc-head">
        <h2>Configuración previa</h2>
        <p className="pc-muted">
          {payload.match.boxer_a.display_name} vs {payload.match.boxer_b.display_name} ·{" "}
          {payload.match.scheduled_date} · {payload.match.match_type_label}
        </p>
      </header>

      {payload.boxers.length > 1 ? (
        <div className="pc-boxer-tabs" role="tablist">
          {payload.boxers.map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={active.id === b.id}
              className={`pc-tab${active.id === b.id ? " pc-tab--active" : ""}`}
              onClick={() => setActiveBoxerId(b.id)}
            >
              {b.display_name}
              {b.locked ? " ✓" : ""}
            </button>
          ))}
        </div>
      ) : null}

      {active.locked && active.config ? (
        <LockedView config={active.config} boxerName={active.display_name} />
      ) : (
        <SetupForm
          matchId={matchId}
          slot={active}
          catalog={payload.catalog}
          onConfirmed={(cfg) => {
            setPayload((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                boxers: prev.boxers.map((b) =>
                  b.id === cfg.boxeador_id
                    ? { ...b, config: cfg, locked: true }
                    : b,
                ),
              };
            });
          }}
        />
      )}
    </div>
  );
}
