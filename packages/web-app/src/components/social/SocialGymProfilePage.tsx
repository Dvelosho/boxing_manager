import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  featuredBoxers,
  getNpcGym,
  isNpcSocialGymId,
  playerSocialProfile,
  socialWeightClassLabel,
  type SocialGymBoxer,
  type SocialGymProfile,
} from "@boxing-manager/sim-core/social";
import { serverDateIso } from "@boxing-manager/sim-core/serverTime";
import { formatPopularity } from "../../data/economyLabels";
import { useRoster } from "../../hooks/useRoster";
import {
  fetchPublicGym,
  publicGymsEnabled,
} from "../../lib/publicGym";
import {
  getLastServerNowPayload,
  serverClockEnforced,
} from "../../lib/serverClock";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { ReportGymPanel } from "./ReportGymPanel";
import { SocialGymMark } from "./SocialGymMark";

export function SocialGymProfilePage() {
  const { gymId: profileId = "" } = useParams();
  const roster = useRoster();
  const gym = useManagerStore((s) => s.gym);
  const gymState = useManagerStore((s) => s.gymState);
  const social = useManagerStore((s) => s.social);
  const uid = useManagerStore((s) => s.uid);
  const playerGymId = useManagerStore((s) => s.gymId());
  const gameDate = useManagerStore((s) => s.gameDate);
  const likeSocialGym = useManagerStore((s) => s.likeSocialGym);
  const [notice, setNotice] = useState<string | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [remoteProfile, setRemoteProfile] = useState<SocialGymProfile | null>(
    null,
  );
  const [remoteTried, setRemoteTried] = useState(false);

  const seedKey = `${uid ?? ""}:${playerGymId}`;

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

  useEffect(() => {
    if (!profileId || !publicGymsEnabled() || isNpcSocialGymId(profileId)) {
      setRemoteProfile(null);
      setRemoteTried(true);
      return;
    }
    if (gym && profileId === gym.id) {
      setRemoteProfile(null);
      setRemoteTried(true);
      return;
    }
    let cancelled = false;
    setRemoteTried(false);
    void fetchPublicGym(profileId).then((p) => {
      if (cancelled) return;
      setRemoteProfile(p);
      setRemoteTried(true);
    });
    return () => {
      cancelled = true;
    };
  }, [profileId, gym]);

  const profile: SocialGymProfile | null = useMemo(() => {
    if (gym && profileId === gym.id) {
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
    }
    if (remoteProfile) return remoteProfile;
    const npc = getNpcGym(seedKey, profileId);
    if (!npc) return null;
    return {
      ...npc,
      likesReceived: social.npcLikesReceived[npc.id] ?? 0,
    };
  }, [
    gym,
    gymState.popularity,
    playerBoxers,
    profileId,
    remoteProfile,
    seedKey,
    social,
    uid,
  ]);

  if (!profile) {
    if (publicGymsEnabled() && !remoteTried) {
      return (
        <section className="p-4 text-sm text-[var(--color-muted)]">
          Cargando perfil…
        </section>
      );
    }
    return <Navigate to="/social" replace />;
  }

  const isSelf = profile.id === playerGymId;
  const likeDayKey = serverClockEnforced()
    ? (getLastServerNowPayload()?.dateIso ?? serverDateIso())
    : gameDate;
  const likedToday =
    profile.kind === "npc"
      ? social.likesGivenByDate[profile.id] === gameDate
      : social.likesGivenByDate[profile.id] === likeDayKey ||
        social.likesGivenByDate[profile.id] === gameDate;
  const featured = featuredBoxers(profile.boxers, 6);

  async function onLike() {
    setLikeBusy(true);
    try {
      const res = await likeSocialGym(profile!.id);
      setNotice(res.ok ? "Like enviado." : res.reason);
      if (res.ok && publicGymsEnabled() && profile!.kind === "player") {
        const fresh = await fetchPublicGym(profile!.id);
        if (fresh) setRemoteProfile(fresh);
      }
    } finally {
      setLikeBusy(false);
    }
  }

  const subtitle =
    isSelf
      ? "Tu gym"
      : profile.kind === "player"
        ? "Gym rival"
        : "Relleno NPC";

  return (
    <section className="flex flex-col gap-6" data-testid="social-gym-profile">
      <p className="text-xs text-[var(--color-muted)]">
        <Link to="/social" className="text-brand-light underline">
          Social
        </Link>
      </p>

      <header className="flex items-start gap-3">
        <SocialGymMark
          logo={profile.logo}
          logoUrl={profile.logoUrl}
          name={profile.name}
        />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl">{profile.name}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">{subtitle}</p>
          <p
            className="mt-2 text-sm tabular-nums"
            data-testid="social-profile-stats"
          >
            Fama {formatPopularity(profile.fame)} · Likes recibidos{" "}
            {profile.likesReceived}
          </p>
        </div>
        {!isSelf && (
          <Button
            variant={likedToday ? "secondary" : "primary"}
            className="shrink-0 text-xs"
            disabled={likedToday || likeBusy}
            onClick={() => void onLike()}
            data-testid="social-profile-like"
          >
            {likedToday ? "Like dado" : likeBusy ? "…" : "Like"}
          </Button>
        )}
      </header>

      {notice && (
        <p
          className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm"
          role="status"
        >
          {notice}
        </p>
      )}

      <div>
        <h2 className="font-display text-lg">Boxeadores destacados</h2>
        {featured.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Sin boxeadores todavía.
          </p>
        ) : (
          <ul
            className="mt-2 flex flex-col gap-2"
            data-testid="social-featured-boxers"
          >
            {featured.map((b) => (
              <li
                key={b.id}
                className="rounded-md border border-white/10 px-3 py-2 text-sm"
              >
                <p className="font-semibold">
                  {b.name}
                  {b.nickname ? ` «${b.nickname}»` : ""}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {socialWeightClassLabel(b.weightClass)} · {b.wins}-{b.losses}-
                  {b.draws} · fama {formatPopularity(b.popularity)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ReportGymPanel targetGymId={profile.id} isSelf={isSelf} />
    </section>
  );
}
