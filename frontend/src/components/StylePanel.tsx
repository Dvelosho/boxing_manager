import type { HabilidadItem } from "../boxerTypes";

type Props = {
  postura: string;
  posturaLabel: string;
  guardia: string;
  guardiaLabel: string;
  habilidades: HabilidadItem[];
};

const POSTURA_CLASS: Record<string, string> = {
  ortodoxa: "postura-ortodoxa",
  zurda: "postura-zurda",
  agachada: "postura-agachada",
};

const GUARDIA_CLASS: Record<string, string> = {
  ortodoxa: "guardia-ortodoxa",
  alta: "guardia-alta",
  philly_shell: "guardia-philly",
  peek_a_boo: "guardia-peek",
};

function bucketTitle(bucket: string): string {
  if (bucket === "combos") return "Combos";
  if (bucket === "defensas") return "Defensas";
  return "Técnicas";
}

export function StylePanel({
  postura,
  posturaLabel,
  guardia,
  guardiaLabel,
  habilidades,
}: Props) {
  const grouped = {
    combos: habilidades.filter((h) => h.bucket === "combos"),
    defensas: habilidades.filter((h) => h.bucket === "defensas"),
    tecnicas: habilidades.filter((h) => h.bucket === "tecnicas"),
  };

  return (
    <section className="bp-section bp-style" aria-label="Habilidades especiales">
      <header className="bp-section__head">
        <h2>Habilidades</h2>
        <span className="bp-badge bp-badge--muted">Catálogo</span>
      </header>

      <div className="bp-postura bp-style-summary">
        <span
          className={`bp-postura__icon ${POSTURA_CLASS[postura] ?? ""}`}
          aria-hidden="true"
        />
        <div>
          <p className="bp-postura__label">Resumen</p>
          <p className="bp-postura__value">
            {posturaLabel} · Guardia {guardiaLabel}
          </p>
        </div>
        <span
          className={`bp-postura__icon ${GUARDIA_CLASS[guardia] ?? ""}`}
          aria-hidden="true"
        />
      </div>

      <div className="bp-habilidades">
        {(["combos", "defensas", "tecnicas"] as const).map((bucket) => {
          const items = grouped[bucket];
          if (!items.length) return null;
          return (
            <div key={bucket} className="bp-hab-group">
              <h3>{bucketTitle(bucket)}</h3>
              <ul className="bp-hab-list">
                {items.map((item) => (
                  <li key={`${bucket}-${item.slug}`} className="bp-hab">
                    <div className="bp-hab__top">
                      <strong>{item.nombre}</strong>
                      <span className="bp-hab__kind">{item.kind}</span>
                    </div>
                    {item.description ? (
                      <p className="bp-hab__desc">{item.description}</p>
                    ) : null}
                    <p className="bp-hab__energy">{item.energy_cost}</p>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {!habilidades.length ? (
          <p className="bp-empty">Sin habilidades especiales todavía.</p>
        ) : null}
      </div>
    </section>
  );
}
