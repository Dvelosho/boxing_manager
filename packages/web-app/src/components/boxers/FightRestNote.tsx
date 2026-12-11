import { fightRestBlock, type FightCooldownSubject } from "@boxing-manager/sim-core/fightCooldown";

type Props = {
  boxer: FightCooldownSubject & { id: string };
  gameDate: string;
  className?: string;
};

/** "Descansa N días más (disponible el …)" while the boxer rests between fights. */
export function FightRestNote({ boxer, gameDate, className = "" }: Props) {
  const block = fightRestBlock(boxer, gameDate);
  if (!block) return null;
  return (
    <p
      className={`text-xs text-amber-300 ${className}`}
      data-testid={`fight-rest-${boxer.id}`}
    >
      {block}
    </p>
  );
}
