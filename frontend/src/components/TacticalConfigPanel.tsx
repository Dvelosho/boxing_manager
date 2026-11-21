import { useState } from "react";
import { saveBoxerStyle } from "../boxerApi";
import type {
  BoxerProfilePayload,
  CombatCatalog,
  GolpeCard,
  GuardiaCard,
  PosturaCard,
} from "../boxerTypes";

type Props = {
  boxerId: number;
  catalog: CombatCatalog;
  guardiaId: number | null;
  posturaId: number | null;
  golpesPreferidos: GolpeCard[];
  onSaved: (payload: BoxerProfilePayload) => void;
};

function toggleGolpe(selected: number[], id: number, max: number): number[] {
  if (selected.includes(id)) {
    return selected.filter((x) => x !== id);
  }
  if (selected.length >= max) {
    return [...selected.slice(1), id];
  }
  return [...selected, id];
}

export function TacticalConfigPanel({
  boxerId,
  catalog,
  guardiaId,
  posturaId,
  golpesPreferidos,
  onSaved,
}: Props) {
  const [guardia, setGuardia] = useState<number | null>(guardiaId);
  const [postura, setPostura] = useState<number | null>(posturaId);
  const [golpes, setGolpes] = useState<number[]>(
    golpesPreferidos.map((g) => g.id),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const maxGolpes = catalog.max_golpes_preferidos || 2;
  const savedGolpeIds = new Set(golpesPreferidos.map((g) => g.id));
  const dirty =
    guardia !== guardiaId ||
    postura !== posturaId ||
    golpes.length !== golpesPreferidos.length ||
    golpes.some((id) => !savedGolpeIds.has(id));

  async function handleSave() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const payload = await saveBoxerStyle(boxerId, {
        guardia_actual_id: guardia,
        postura_actual_id: postura,
        golpes_preferidos: golpes,
      });
      onSaved(payload);
      setGuardia(payload.guardia_actual_id);
      setPostura(payload.postura_actual_id);
      setGolpes(payload.golpes_preferidos.map((g) => g.id));
      setMessage("Configuración táctica guardada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bp-section bp-tactical" aria-label="Configuración táctica">
      <header className="bp-section__head">
        <h2>Configuración táctica</h2>
        <span className="bp-badge bp-badge--muted">Perfil</span>
      </header>

      <div className="bp-tactical__block">
        <h3>Guardia</h3>
        <div className="bp-card-grid" role="radiogroup" aria-label="Guardia">
          {catalog.guardias.map((card: GuardiaCard) => {
            const selected = guardia === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`bp-card${selected ? " bp-card--selected" : ""}`}
                onClick={() => setGuardia(card.id)}
              >
                <strong className="bp-card__title">{card.nombre}</strong>
                <p className="bp-card__mods">{card.mods_summary}</p>
                {card.descripcion_ventajas ? (
                  <p className="bp-card__hint">{card.descripcion_ventajas}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bp-tactical__block">
        <h3>Postura</h3>
        <div className="bp-card-grid" role="radiogroup" aria-label="Postura">
          {catalog.posturas.map((card: PosturaCard) => {
            const selected = postura === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`bp-card${selected ? " bp-card--selected" : ""}`}
                onClick={() => setPostura(card.id)}
              >
                <strong className="bp-card__title">{card.nombre}</strong>
                <p className="bp-card__mods">{card.mods_summary}</p>
                {card.descripcion_ventajas ? (
                  <p className="bp-card__hint">{card.descripcion_ventajas}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bp-tactical__block">
        <h3>
          Golpes preferidos{" "}
          <span className="bp-muted">
            ({golpes.length}/{maxGolpes})
          </span>
        </h3>
        <p className="bp-tactical__help">
          Elige hasta {maxGolpes}. Si marcas un tercero, se reemplaza el más antiguo.
        </p>
        <div className="bp-card-grid bp-card-grid--golpes" role="group" aria-label="Golpes">
          {catalog.golpes.map((card: GolpeCard) => {
            const selected = golpes.includes(card.id);
            const order = golpes.indexOf(card.id);
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={selected}
                className={`bp-card${selected ? " bp-card--selected" : ""}`}
                onClick={() => setGolpes((prev) => toggleGolpe(prev, card.id, maxGolpes))}
              >
                <strong className="bp-card__title">
                  {selected ? `${order + 1}. ` : ""}
                  {card.nombre}
                </strong>
                <p className="bp-card__mods">
                  Energía {card.costo_energia} · Daño {card.daño_base}
                </p>
                {card.descripcion ? (
                  <p className="bp-card__hint">{card.descripcion}</p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bp-tactical__actions">
        <button
          type="button"
          className="bp-btn"
          disabled={saving || !dirty || guardia == null || postura == null}
          onClick={() => void handleSave()}
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
        {message ? <p className="bp-tactical__ok">{message}</p> : null}
        {error ? <p className="bp-tactical__err">{error}</p> : null}
      </div>
    </section>
  );
}
