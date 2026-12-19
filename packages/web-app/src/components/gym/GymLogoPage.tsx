import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useManagerStore } from "../../stores/managerStore";
import { emptyGymLogo, logoPreviewUrl, type GymLogoSpec } from "../../data/gymLogo";
import { Button } from "../common/Button";
import { GymLogoComposer } from "./GymLogoComposer";
import { AppLogo } from "../common/AppLogo";

const PLACEHOLDER_LOGO = "/sprites/icon-192.png";

export function GymLogoPage() {
  const gym = useManagerStore((s) => s.gym);
  const onboarding = useManagerStore((s) => s.onboarding);
  const setGym = useManagerStore((s) => s.setGym);
  const finishOnboardingLogo = useManagerStore((s) => s.finishOnboardingLogo);
  const navigate = useNavigate();
  const [logo, setLogo] = useState<GymLogoSpec>(() => gym?.logo ?? emptyGymLogo());

  if (!gym) return <Navigate to="/gimnasio/nuevo" replace />;
  if (!onboarding.demoFightDone) {
    return <Navigate to="/onboarding/pelea" replace />;
  }
  if (onboarding.logoDone) {
    return <Navigate to="/boxeadores/nuevo?primer=1" replace />;
  }

  function save() {
    if (!gym) return;
    const preview = logoPreviewUrl(logo) || PLACEHOLDER_LOGO;
    setGym({
      name: gym.name,
      city: gym.city,
      country: gym.country,
      countryId: gym.countryId,
      cityId: gym.cityId,
      region: gym.region,
      regionId: gym.regionId,
      logoUrl: preview,
      logo,
    });
    finishOnboardingLogo();
    navigate("/boxeadores/nuevo?primer=1", { replace: true });
  }

  function skip() {
    finishOnboardingLogo();
    navigate("/boxeadores/nuevo?primer=1", { replace: true });
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 py-8">
      <AppLogo variant="horizontal" className="h-10 w-auto self-start" />
      <h1 className="mt-4 font-display text-2xl">Escudo del gimnasio</h1>
      <p className="mt-1 text-sm text-[var(--color-muted)]">
        Puedes crearlo ahora o saltarlo y hacerlo más tarde.
      </p>
      <div className="mt-6">
        <GymLogoComposer value={logo} onChange={setLogo} />
      </div>
      <Button className="mt-6 w-full" onClick={save} data-testid="gym-logo-save">
        Guardar escudo
      </Button>
      <Button
        variant="secondary"
        className="mt-3 w-full"
        onClick={skip}
        data-testid="gym-logo-skip"
      >
        Saltar por ahora
      </Button>
    </div>
  );
}
