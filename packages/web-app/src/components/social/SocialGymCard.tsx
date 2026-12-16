import { Link } from "react-router-dom";
import {
  featuredBoxers,
  type SocialGymProfile,
} from "@boxing-manager/sim-core/social";
import { formatPopularity } from "../../data/economyLabels";
import { weightClassLabel } from "../../data/bodyLabels";
import { SocialGymMark } from "./SocialGymMark";
import { Button } from "../common/Button";

type Props = {
  profile: SocialGymProfile;
  likedToday: boolean;
  isSelf: boolean;
  onLike: () => void;
  likeBusy?: boolean;
};

function kindLabel(profile: SocialGymProfile, isSelf: boolean): string {
  if (isSelf || (profile.kind === "player" && !profile.ownerPlayerId)) {
    return isSelf ? "Tu gym" : "Gym";
  }
  if (profile.kind === "player") return "Gym rival";
  return "Relleno NPC";
}

export function SocialGymCard({
  profile,
  likedToday,
  isSelf,
  onLike,
  likeBusy = false,
}: Props) {
  const featured = featuredBoxers(profile.boxers, 3);
  return (
    <article
      className="flex flex-col gap-3 rounded-md border border-white/10 bg-black/20 p-3"
      data-testid={`social-gym-${profile.id}`}
      data-kind={profile.kind}
    >
      <div className="flex items-start gap-3">
        <SocialGymMark
          logo={profile.logo}
          logoUrl={profile.logoUrl}
          name={profile.name}
        />
        <div className="min-w-0 flex-1">
          <Link
            to={`/social/gym/${profile.id}`}
            className="font-display text-lg text-brand-light underline-offset-2 hover:underline"
            data-testid={`social-gym-link-${profile.id}`}
          >
            {profile.name}
          </Link>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {kindLabel(profile, isSelf)}
          </p>
          <p className="mt-1 text-sm tabular-nums">
            Fama {formatPopularity(profile.fame)} · Likes {profile.likesReceived}
          </p>
        </div>
        {!isSelf && (
          <Button
            variant={likedToday ? "secondary" : "primary"}
            className="shrink-0 text-xs"
            disabled={likedToday || likeBusy}
            onClick={onLike}
            data-testid={`social-like-${profile.id}`}
          >
            {likedToday ? "Like dado" : likeBusy ? "…" : "Like"}
          </Button>
        )}
      </div>
      {featured.length > 0 && (
        <ul className="space-y-1 text-xs text-[var(--color-muted)]">
          {featured.map((b) => (
            <li key={b.id}>
              {b.name}
              {b.nickname ? ` «${b.nickname}»` : ""} ·{" "}
              {weightClassLabel(b.weightClass)} · fama{" "}
              {formatPopularity(b.popularity)}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
