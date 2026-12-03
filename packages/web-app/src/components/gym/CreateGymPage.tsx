import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { AuthField } from "../auth/AuthForm";

const PLACEHOLDER_LOGO = "/sprites/icon-192.png";

export function CreateGymPage() {
  const { user } = useAuth();
  const loadForUid = useManagerStore((s) => s.loadForUid);
  const setGym = useManagerStore((s) => s.setGym);
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !city.trim() || !country.trim()) {
      setError("Nombre, ciudad y país son obligatorios.");
      return;
    }

    if (!user?.uid) {
      setError("Debes iniciar sesión para crear un gimnasio.");
      return;
    }

    try {
      // Ensure store is keyed to the auth uid (avoids silent no-op in commit).
      if (!useManagerStore.getState().uid) {
        loadForUid(user.uid);
      }

      // Logo URL is optional — empty uses app icon placeholder.
      const saved = setGym({
        name,
        city,
        country,
        logoUrl: logoUrl.trim() || PLACEHOLDER_LOGO,
      });

      if (!saved) {
        setError("No se pudo guardar el gimnasio. Intenta de nuevo.");
        return;
      }

      // Crear gym → directo a crear el primer (y único gratis) boxeador.
      navigate("/boxeadores/nuevo?primer=1", { replace: true });
    } catch {
      // Persist / id generation must never look like a dead button.
      setError("No se pudo guardar el gimnasio. Intenta de nuevo.");
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 py-8">
      <p className="font-display text-2xl tracking-wide text-brand">
        Boxing Manager
      </p>
      <h1 className="mt-4 font-display text-2xl">Tu primer gimnasio</h1>
      <p className="mt-1 text-sm text-[var(--color-muted)]">
        Nombre, ciudad, país y un logo (URL opcional o placeholder).
      </p>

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
        <AuthField
          id="gym-city"
          label="Ciudad"
          value={city}
          onChange={setCity}
          placeholder="Santiago"
        />
        <AuthField
          id="gym-country"
          label="País"
          value={country}
          onChange={setCountry}
          placeholder="Chile"
        />
        <AuthField
          id="gym-logo"
          label="Logo (URL opcional)"
          value={logoUrl}
          onChange={setLogoUrl}
          required={false}
          placeholder="https://… o vacío para placeholder"
        />

        <div className="flex items-center gap-3 rounded-md border border-white/10 bg-white/5 p-3">
          <img
            src={logoUrl.trim() || PLACEHOLDER_LOGO}
            alt=""
            className="h-14 w-14 rounded-md object-cover bg-black/40"
            onError={(e) => {
              (e.target as HTMLImageElement).src = PLACEHOLDER_LOGO;
            }}
          />
          <p className="text-xs text-[var(--color-muted)]">
            Vista previa del logo. Si la URL falla, usamos el icono de la app.
          </p>
        </div>

        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full">
          Crear gimnasio
        </Button>
      </form>
    </div>
  );
}
