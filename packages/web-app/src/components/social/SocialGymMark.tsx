import type { SocialGymLogo } from "@boxing-manager/sim-core/social";

type Props = {
  logo: SocialGymLogo | null;
  logoUrl?: string | null;
  name: string;
  size?: "sm" | "md";
};

/** Compact mark for NPC palettes or a player logo URL. */
export function SocialGymMark({ logo, logoUrl, name, size = "md" }: Props) {
  const dim = size === "sm" ? "h-10 w-10 text-sm" : "h-14 w-14 text-lg";
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt=""
        className={`${dim} shrink-0 rounded-md object-cover`}
        data-testid="social-gym-mark-img"
      />
    );
  }
  if (logo) {
    return (
      <span
        className={`${dim} flex shrink-0 items-center justify-center rounded-md font-display font-bold`}
        style={{ backgroundColor: logo.primary, color: logo.secondary }}
        aria-hidden
        data-testid="social-gym-mark"
      >
        {logo.mark}
      </span>
    );
  }
  return (
    <span
      className={`${dim} flex shrink-0 items-center justify-center rounded-md bg-white/10 font-display font-bold`}
      aria-hidden
      data-testid="social-gym-mark-fallback"
    >
      {name.trim().charAt(0).toUpperCase() || "G"}
    </span>
  );
}
