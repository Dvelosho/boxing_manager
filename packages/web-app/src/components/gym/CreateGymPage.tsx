import { FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { validateGymName } from "@boxing-manager/sim-core/moderation";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { useAuth } from "../../auth/AuthContext";
import {
  citiesForCountry,
  cityLabel,
  countryLabel,
  regionOfCity,
} from "../../data/gymLocations";
import { GYM_COUNTRIES } from "../../data/gymLocations";
import {
  detectBrowserTimezone,
  resolvePlayerTimezone,
} from "../../data/playerTimezone";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { AuthField } from "../auth/AuthForm";
import { Modal } from "../common/Modal";
import { AppLogo } from "../common/AppLogo";

const SELECT_CLASS =
  "min-h-touch rounded-md border border-white/15 bg-black/30 px-3";

function defaultCityId(countryId: string): string {
  const cities = citiesForCountry(countryId);
  return cities.find((c) => c.id === "santiago")?.id ?? cities[0]?.id ?? "";
}

export function CreateGymPage() {
  const { user } = useAuth();
  const loadForUid = useManagerStore((s) => s.loadForUid);
  const setGym = useManagerStore((s) => s.setGym);
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [countryId, setCountryId] = useState(GYM_COUNTRIES[0]?.id ?? "CL");
  const cities = useMemo(() => citiesForCountry(countryId), [countryId]);
  const [cityId, setCityId] = useState(() => defaultCityId(countryId));
  const [error, setError] = useState<string | null>(null);
  const [tipOpen, setTipOpen] = useState(true);
  const browserTz = useMemo(() => detectBrowserTimezone(), []);
  const playerTimezone = useMemo(
    () =>
      resolvePlayerTimezone({
        browserTz,
        countryId,
        cityId,
      }),
    [browserTz, countryId, cityId],
  );

  function onCountry(next: string) {
    setCountryId(next);
    setCityId(defaultCityId(next));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("El nombre del gimnasio es obligatorio.");
      return;
    }
    const nameCheck = validateGymName(name);
    if (!nameCheck.ok) {
      setError(nameCheck.reason);
      return;
    }
    if (!countryId || !cityId) {
      setError("País y ciudad son obligatorios.");
      return;
    }

    if (!user?.uid) {
      setError("Debes iniciar sesión para crear un gimnasio.");
      return;
    }

    try {
      if (!useManagerStore.getState().uid) {
        loadForUid(user.uid);
      }

      const region = regionOfCity(countryId, cityId);
      const saved = setGym({
        name,
        city: cityLabel(countryId, cityId),
        country: countryLabel(countryId),
        countryId,
        cityId,
        region: region?.label ?? null,
        regionId: region?.id ?? null,
        logoUrl: null,
        logo: null,
        playerTimezone,
      });

      if (!saved) {
        setError("No se pudo guardar el gimnasio. Intenta de nuevo.");
        return;
      }

      navigate("/onboarding/pelea", { replace: true });
    } catch {
      setError("No se pudo guardar el gimnasio. Intenta de nuevo.");
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 py-8">
      <AppLogo variant="horizontal" className="h-10 w-auto self-start" />
      <h1 className="mt-4 font-display text-2xl">Tu primer gimnasio</h1>
      <p
        className="mt-1 text-sm text-[var(--color-muted)]"
        data-testid="gym-create-welcome"
      >
        Ponle nombre a tu gym y elige ciudad y país. Después viene una pelea corta.
      </p>
      <aside
        className="mt-3 rounded-md border border-amber-400/30 bg-amber-500/10 p-3 text-sm"
        data-testid="tutorial-gym-tip"
      >
        {tutorialConfig.copy.gymCreateTip}
      </aside>

      <Modal
        open={tipOpen}
        title="Tu gimnasio"
        onClose={() => setTipOpen(false)}
      >
        <p className="text-sm leading-relaxed" data-testid="tutorial-gym-popup">
          Bienvenido a Mochero Boxing Manager, sigue los pasos para aprender lo
          básico del juego. ¡Buena suerte!
        </p>
        <Button
          className="mt-4 w-full"
          onClick={() => setTipOpen(false)}
          data-testid="tutorial-gym-popup-ok"
        >
          Entendido
        </Button>
      </Modal>

      <form
        className="mt-6 flex flex-col gap-4"
        onSubmit={onSubmit}
        noValidate
      >
        <AuthField
          id="gym-name"
          label="Nombre del gimnasio"
          value={name}
          onChange={setName}
          placeholder="Gimnasio Centro"
        />

        <label className="flex flex-col gap-1 text-sm" htmlFor="gym-country">
          <span className="text-[var(--color-muted)]">País</span>
          <select
            id="gym-country"
            className={SELECT_CLASS}
            value={countryId}
            onChange={(e) => onCountry(e.target.value)}
            data-testid="gym-country"
          >
            {GYM_COUNTRIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm" htmlFor="gym-city">
          <span className="text-[var(--color-muted)]">Ciudad</span>
          <select
            id="gym-city"
            className={SELECT_CLASS}
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            data-testid="gym-city"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <p
          className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs text-[var(--color-muted)]"
          data-testid="gym-timezone"
        >
          Zona horaria para informes diarios:{" "}
          <span className="font-semibold text-white">{playerTimezone}</span>
          {browserTz
            ? " (navegador + ubicación)."
            : " (según país y ciudad)."}
        </p>

        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" data-testid="gym-create-submit">
          Crear gimnasio
        </Button>
      </form>
    </div>
  );
}
