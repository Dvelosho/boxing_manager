import { useId } from "react";

export const APP_NAME = "Mochero Boxing Manager";
export const APP_SHORT_NAME = "MBM";

/** Palette from the app tokens (tailwind `brand` + `:root` CSS vars). */
export const LOGO_COLORS = {
  brand: "#d32f2f",
  brandDark: "#9a0007",
  brandLight: "#ff6659",
  bg: "#0f0f14",
  surface: "#1a1a24",
  text: "#f5f5f7",
  muted: "#a0a0b0",
} as const;

/**
 * "MBM" glyphs as paths (60 units tall) so the mark renders the same without
 * web fonts. `public/icons/mbm-mark.svg` repeats these paths verbatim.
 */
export const MBM_GLYPHS = {
  m: "M0 60V0h17l15 25 15-25h17v60H50V27L32 54 14 27v33z",
  b: "M0 0h36c9 0 15 5 15 13v4c0 5-3 9-7 11 5 2 8 6 8 12v6c0 9-6 14-15 14H0zM14 12v12h18c3 0 5-2 5-5v-2c0-3-2-5-5-5zM14 36v12h20c3 0 5-2 5-5v-2c0-3-2-5-5-5z",
} as const;

/** Glyph block width after the italic skew (letters span 0–192). */
const WORD_W = 206;
const SKEW = "translate(11 0) skewX(-10)";

type Variant = "stacked" | "horizontal" | "mark";

type Props = {
  variant?: Variant;
  className?: string;
  testId?: string;
};

function Wordmark({ gradientId }: { gradientId: string }) {
  return (
    <g transform={SKEW}>
      <g fill={LOGO_COLORS.brandDark} transform="translate(3 3)">
        <path d={MBM_GLYPHS.m} />
        <path d={MBM_GLYPHS.b} transform="translate(70 0)" fillRule="evenodd" />
        <path d={MBM_GLYPHS.m} transform="translate(128 0)" />
      </g>
      <path d={MBM_GLYPHS.m} fill={LOGO_COLORS.text} />
      <path
        d={MBM_GLYPHS.b}
        transform="translate(70 0)"
        fill={`url(#${gradientId})`}
        fillRule="evenodd"
      />
      <path d={MBM_GLYPHS.m} transform="translate(128 0)" fill={LOGO_COLORS.text} />
    </g>
  );
}

function BrandGradient({ id }: { id: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={LOGO_COLORS.brandLight} />
      <stop offset="1" stopColor={LOGO_COLORS.brand} />
    </linearGradient>
  );
}

const SUBTITLE_FONT = {
  fontFamily: '"Oswald", Impact, "Arial Narrow", sans-serif',
  fontWeight: 700,
} as const;

/**
 * Game wordmark. `stacked`: big MBM + full name below (login, create gym).
 * `horizontal`: compact MBM + name on two lines (top bar). `mark`: square icon.
 */
export function AppLogo({ variant = "stacked", className, testId = "app-logo" }: Props) {
  const gradientId = `mbm-grad-${useId().replace(/:/g, "")}`;

  if (variant === "mark") {
    return (
      <svg
        viewBox="0 0 256 256"
        role="img"
        aria-label={APP_NAME}
        className={className}
        data-testid={testId}
        data-variant={variant}
      >
        <defs>
          <BrandGradient id={gradientId} />
        </defs>
        <rect width="256" height="256" rx="48" fill={LOGO_COLORS.bg} />
        <rect
          x="14"
          y="14"
          width="228"
          height="228"
          rx="38"
          fill="none"
          stroke={LOGO_COLORS.brand}
          strokeWidth="8"
        />
        <g transform="translate(51 99) scale(0.74)">
          <Wordmark gradientId={gradientId} />
          <path d="M8 74h192l-4 10H4z" fill={LOGO_COLORS.brand} />
        </g>
      </svg>
    );
  }

  if (variant === "horizontal") {
    return (
      <svg
        viewBox="0 0 352 66"
        role="img"
        aria-label={APP_NAME}
        className={className}
        data-testid={testId}
        data-variant={variant}
      >
        <defs>
          <BrandGradient id={gradientId} />
        </defs>
        <Wordmark gradientId={gradientId} />
        <path d="M218 4h4l-10 58h-4z" fill={LOGO_COLORS.brand} />
        <g style={SUBTITLE_FONT} fill={LOGO_COLORS.text}>
          <text x="226" y="27" fontSize="24" textLength="124" lengthAdjust="spacingAndGlyphs">
            MOCHERO
          </text>
          <text
            x="224"
            y="58"
            fontSize="20"
            textLength="126"
            lengthAdjust="spacingAndGlyphs"
            fill={LOGO_COLORS.brandLight}
          >
            BOXING MANAGER
          </text>
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${WORD_W} 100`}
      role="img"
      aria-label={APP_NAME}
      className={className}
      data-testid={testId}
      data-variant={variant}
    >
      <defs>
        <BrandGradient id={gradientId} />
      </defs>
      <Wordmark gradientId={gradientId} />
      <path d="M6 70h198l-3 6H3z" fill={LOGO_COLORS.brand} />
      <text
        x="3"
        y="97"
        fontSize="17"
        textLength="200"
        lengthAdjust="spacingAndGlyphs"
        fill={LOGO_COLORS.text}
        style={SUBTITLE_FONT}
      >
        MOCHERO BOXING MANAGER
      </text>
    </svg>
  );
}
