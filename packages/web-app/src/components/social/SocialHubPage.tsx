import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  canEnterSocialWeightClass,
  fillSocialHubProfiles,
  npcGymProfiles,
  openSocialWeightClasses,
  playerSocialProfile,
  socialWeightClassLabel,
  type SocialGymBoxer,
  type SocialGymProfile,
} from "@boxing-manager/sim-core/social";
import { useRoster } from "../../hooks/useRoster";
import {
  listPublicGyms,
  publicGymsEnabled,
} from "../../lib/publicGym";
import {
  getLastServerNowPayload,
  serverClockEnforced,
} from "../../lib/serverClock";
import { serverDateIso } from "@boxing-manager/sim-core/serverTime";
import { useManagerStore } from "../../stores/managerStore";
import { SocialGymCard } from "./SocialGymCard";

export function SocialHubPage() {
  const roster = useRoster();
  const gym = useManagerStore((s) => s.gym);
  const gymState = useManagerStore((s) => s.gymState);
  const social = useManagerStore((s) => s.social);
  const uid = useManagerStore((s) => s.uid);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gymId = useManagerStore((s) => s.gymId());
  const likeSocialGym = useManagerStore((s) => s.likeSocialGym);
  const syncSocialDay = useManagerStore((s) => s.syncSocialDay);
  const [notice, setNotice] = useState<string | null>(null);
  const [likingId, setLikingId] = useState<string | null>(null);
  const [remoteGyms, setRemoteGyms] = useState<SocialGymProfile[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");

  useEffect(() => {
    syncSocialDay();
  }, [syncSocialDay, gameDate]);

  useEffect(() => {
    if (!publicGymsEnabled()) {
      setRemoteGyms([]);
      setRemoteStatus("idle");
      return;
    }
    let cancelled = false;
    setRemoteStatus("loading");
    void listPublicGyms()
      .then((list) => {
        if (cancelled) return;
        setRemoteGyms(list);
        setRemoteStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteGyms([]);
        setRemoteStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [gymId, social.likesReceived]);

  const seedKey = `${uid ?? ""}:${gymId}`;
  const openClasses = openSocialWeightClasses();

  const playerBoxers: SocialGymBoxer[] = useMemo(
    () =>
      roster.map((b) => ({
        id: b.id,
        name: b.name,
        nickname: b.nickname ?? "",
        weightClass: b.weightClass,
        popularity: b.popularity,
        wins: b.wins,
        losses: b.losses,
        draws: b.draws,
      })),
    [roster],
  );

  const playerProfile = useMemo(() => {
    if (!gym) return null;
    return playerSocialProfile(
      {
        id: gym.id,
        name: gym.name,
        logoUrl: gym.logoUrl,
        fame: gymState.popularity,
        ownerPlayerId: uid,
        boxers: playerBoxers,
      },
      social,
    );
  }, [gym, gymState.popularity, playerBoxers, social, uid]);

  const npcs = useMemo(
    () => npcGymProfiles(seedKey, social),
    [seedKey, social],
  );

  const circuitGyms = useMemo(
    () =>
      fillSocialHubProfiles({
        realGyms: remoteGyms,
        npcGyms: npcs,
        excludeGymId: gymId,
      }),
    [remoteGyms, npcs, gymId],
  );

  async function onLike(targetId: string) {
    setLikingId(targetId);
    try {
      const res = await likeSocialGym(targetId);
      setNotice(res.ok ? "Like enviado." : res.reason);
      if (res.ok && publicGymsEnabled()) {
        const list = await listPublicGyms();
        setRemoteGyms(list);
      }
    } finally {
      setLikingId(null);
    }
  }

  const likeDayKey = serverClockEnforced()
    ? (getLastServerNowPayload()?.dateIso ?? serverDateIso())
    : gameDate;

  function likedToday(profile: SocialGymProfile): boolean {
    const last = social.likesGivenByDate[profile.id];
    if (!last) return false;
    // NPC fill uses gameDate; real gyms use Santiago dayKey when cloud is on.
    if (profile.kind === "npc") return last === gameDate;
    return last === likeDayKey || last === gameDate;
  }

  return (
    <section className="flex flex-col gap-6" data-testid="social-hub">
      <header>
        <h1 className="font-display text-2xl">Social</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Gyms del circuito, likes y categorías de peso. Los eventos se abren
          dentro de cada categoría.
        </p>
        {publicGymsEnabled() ? (
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Likes entre gyms reales: 1 por día (hora de Chile). Los NPC solo
            rellenan la lista.
          </p>
        ) : (
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Modo local: gyms NPC de relleno. Conéctate para ver gyms reales.
          </p>
        )}
      </header>

      {notice && (
        <p
          className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm"
          role="status"
          data-testid="social-notice"
        >
          {notice}
        </p>
      )}

      {playerProfile && (
        <div data-testid="social-own-profile">
          <h2 className="font-display text-lg">Tu gym</h2>
          <div className="mt-2">
            <SocialGymCard
              profile={playerProfile}
              likedToday={false}
              isSelf
              onLike={() => undefined}
            />
          </div>
        </div>
      )}

      <Link
        to="/eventos/mios"
        className="touch-target flex items-center justify-between rounded-md border border-brand/40 bg-brand/10 px-3 py-3 text-sm font-semibold"
        data-testid="social-my-events"
      >
        <span>Mis eventos</span>
        <span className="text-xs font-normal text-brand-light">Ver →</span>
      </Link>

      <div data-testid="social-weight-classes">
        <h2 className="font-display text-lg">Categorías de peso</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Entra solo si tienes al menos un boxeador de esa categoría. Ahí
          están los eventos.
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {openClasses.map((id) => {
            const open = canEnterSocialWeightClass(roster, id);
            return (
              <li key={id}>
                {open ? (
                  <Link
                    to={`/social/categoria/${id}`}
                    className="touch-target flex items-center justify-between rounded-md border border-brand/30 bg-brand/10 px-3 py-2 text-sm font-semibold"
                    data-testid={`social-class-${id}`}
                  >
                    <span>{socialWeightClassLabel(id)}</span>
                    <span className="text-xs font-normal text-brand-light">
                      Entrar →
                    </span>
                  </Link>
                ) : (
                  <span
                    className="touch-target flex items-center justify-between rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm opacity-50"
                    data-testid={`social-class-locked-${id}`}
                    title="Necesitas un boxeador de esta categoría"
                  >
                    <span>{socialWeightClassLabel(id)}</span>
                    <span className="text-xs">Sin boxeador</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div data-testid="social-gym-list">
        <h2 className="font-display text-lg">Gyms del circuito</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Puedes dar un like por gym cada día. En gyms reales la fama la suma
          el servidor (con tope diario).
        </p>
        {remoteStatus === "loading" && (
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            Cargando gyms reales…
          </p>
        )}
        {remoteStatus === "error" && (
          <p className="mt-2 text-xs text-amber-200/90">
            No se pudieron cargar gyms reales; mostrando relleno NPC.
          </p>
        )}
        <div className="mt-3 flex flex-col gap-3">
          {circuitGyms.map((g) => (
            <SocialGymCard
              key={g.id}
              profile={g}
              likedToday={likedToday(g)}
              isSelf={false}
              likeBusy={likingId === g.id}
              onLike={() => void onLike(g.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
