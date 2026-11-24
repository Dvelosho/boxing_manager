import type { ButtonHTMLAttributes, ReactNode } from "react";
import { haptic } from "../../utils/haptic";

type Variant = "primary" | "secondary" | "ghost" | "danger";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
  hapticTap?: boolean;
};

const variants: Record<Variant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand-light active:bg-brand-dark focus-visible:ring-brand",
  secondary:
    "bg-white/10 text-white hover:bg-white/20 focus-visible:ring-white/40",
  ghost: "bg-transparent text-white hover:bg-white/10 focus-visible:ring-white/30",
  danger: "bg-red-800 text-white hover:bg-red-700 focus-visible:ring-red-400",
};

export function Button({
  variant = "primary",
  children,
  className = "",
  hapticTap = true,
  onClick,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`touch-target inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 disabled:opacity-40 ${variants[variant]} ${className}`}
      onClick={(e) => {
        if (hapticTap) haptic("tap");
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
