import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  featuredBoxers,
  getNpcGym,
  playerSocialProfile,
  socialWeightClassLabel,
  type SocialGymBoxer,
  type SocialGymProfile,
} from "@boxing-manager/sim-core/social";
import { formatPopularity } from "../../data/economyLabels";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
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
    seedKey,
    social,
    uid,
  ]);

  if (!profile) {
    return <Navigate to="/social" replace />;
  }

  const isSelf = profile.id === playerGymId;
  const likedToday = social.likesGivenByDate[profile.id] === gameDate;
  const featured = featuredBoxers(profile.boxers, 6);

  function onLike() {
    const res = likeSocialGym(profile!.id);
    setNotice(res.ok ? "Like enviado." : res.reason);
  }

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
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {profile.kind === "player" ? "Tu gym" : "Gym del circuito"}
          </p>
          <p className="mt-2 text-sm tabular-nums" data-testid="social-profile-stats">
            Fama {formatPopularity(profile.fame)} · Likes recibidos{" "}
            {profile.likesReceived}
          </p>
        </div>
        {!isSelf && (
          <Button
            variant={likedToday ? "secondary" : "primary"}
            className="shrink-0 text-xs"
            disabled={likedToday}
            onClick={onLike}
            data-testid="social-profile-like"
          >
            {likedToday ? "Like dado" : "Like"}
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
          <ul className="mt-2 flex flex-col gap-2" data-testid="social-featured-boxers">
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
                  {socialWeightClassLabel(b.weightClass)} ·{" "}
                  {b.wins}-{b.losses}-{b.draws} · fama{" "}
                  {formatPopularity(b.popularity)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
