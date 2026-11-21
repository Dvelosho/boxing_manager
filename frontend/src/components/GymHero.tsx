import type { DashboardGym } from "../types";

type Props = {
  gym: DashboardGym | null;
};

/**
 * Top dashboard visual: rounded gym image with soft shadow.
 * Uses logo when present; otherwise a CSS pixel-art gym placeholder.
 */
export function GymHero({ gym }: Props) {
  const title = gym?.nombre ?? "Tu gimnasio";
  const subtitle = gym
    ? [gym.ubicacion, `Nivel ${gym.nivel}`].filter(Boolean).join(" · ")
    : "Crea un gimnasio para empezar";

  return (
    <figure className="gym-hero">
      <div className="gym-hero__frame" aria-hidden={gym?.logo_url ? undefined : true}>
        {gym?.logo_url ? (
          <img
            className="gym-hero__image"
            src={gym.logo_url}
            alt={`Logo de ${gym.nombre}`}
          />
        ) : (
          <div className="gym-hero__pixel" role="img" aria-label="Gimnasio pixel art">
            <div className="gym-hero__pixel-sky" />
            <div className="gym-hero__pixel-building">
              <span className="gym-hero__pixel-sign">GYM</span>
              <span className="gym-hero__pixel-door" />
              <span className="gym-hero__pixel-window gym-hero__pixel-window--l" />
              <span className="gym-hero__pixel-window gym-hero__pixel-window--r" />
            </div>
            <div className="gym-hero__pixel-ring" />
          </div>
        )}
      </div>
      <figcaption className="gym-hero__caption">
        <strong>{title}</strong>
        <span>{subtitle}</span>
        {gym?.detail_url ? (
          <a className="gym-hero__link" href={gym.detail_url}>
            Ver gimnasio
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}
