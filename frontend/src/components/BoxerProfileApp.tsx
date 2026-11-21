import { useEffect, useState } from "react";
import { fetchBoxerProfile } from "../boxerApi";
import type { BoxerProfilePayload } from "../boxerTypes";
import { PrimaryBars } from "./PrimaryBars";
import { SimulationRadar } from "./SimulationRadar";
import { StylePanel } from "./StylePanel";
import { TacticalConfigPanel } from "./TacticalConfigPanel";

type Props = {
  boxerId: number;
};

type Status = "loading" | "ready" | "error" | "auth" | "not_found";

export function BoxerProfileApp({ boxerId }: Props) {
  const [payload, setPayload] = useState<BoxerProfilePayload | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetchBoxerProfile(boxerId)
      .then((data) => {
        if (cancelled) return;
        setPayload(data);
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
  }, [boxerId]);

  if (status === "auth") {
    return (
      <div className="bp-island bp-island--msg">
        <p>
          Sesión requerida. <a href="/accounts/login/">Inicia sesión</a>.
        </p>
      </div>
    );
  }
  if (status === "not_found") {
    return (
      <div className="bp-island bp-island--msg">
        <p>Boxer no encontrado.</p>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="bp-island bp-island--msg">
        <p>No se pudo cargar el perfil. Recarga la página.</p>
      </div>
    );
  }
  if (!payload || status === "loading") {
    return (
      <div className="bp-island bp-island--msg" aria-busy="true">
        <p>Cargando perfil…</p>
      </div>
    );
  }

  return (
    <div className="bp-island">
      <PrimaryBars stats={payload.primary} sectionLabel={payload.primary_label} />
      <SimulationRadar stats={payload.simulation} />
      <TacticalConfigPanel
        boxerId={boxerId}
        catalog={payload.catalog}
        guardiaId={payload.guardia_actual_id}
        posturaId={payload.postura_actual_id}
        golpesPreferidos={payload.golpes_preferidos}
        onSaved={setPayload}
      />
      <StylePanel
        postura={payload.postura_combate}
        posturaLabel={payload.postura_combate_label}
        guardia={payload.guardia_preferida}
        guardiaLabel={payload.guardia_preferida_label}
        habilidades={payload.habilidades}
      />
    </div>
  );
}
