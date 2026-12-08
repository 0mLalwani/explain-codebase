import type { SVGProps } from "react";

type BrandLogoProps = SVGProps<SVGSVGElement> & {
  animated?: boolean;
};

/**
 * Geometric AST-graph mark representing real resolved imports between modules.
 */
export function BrandLogo({
  animated = false,
  className = "h-8 w-8",
  ...props
}: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="ec-accent-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent)" />
          <stop offset="55%" stopColor="var(--kind-typescript)" />
          <stop offset="100%" stopColor="var(--kind-tsx)" />
        </linearGradient>
      </defs>

      {/* Outer precision frame */}
      <path
        d="M32 5L55 18.25V45.75L32 59L9 45.75V18.25L32 5Z"
        stroke="url(#ec-accent-grad)"
        strokeWidth="2.2"
        strokeLinejoin="round"
        className={animated ? "animate-draw-stroke" : undefined}
      />

      {/* Inner resolved import edges */}
      <path
        d="M21 24L32 39L43 24M21 24H43"
        stroke="var(--foreground)"
        strokeOpacity="0.35"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 24L32 39L43 24M21 24H43"
        stroke="url(#ec-accent-grad)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? "animate-flow-dash" : undefined}
      />

      {/* AST Module Nodes */}
      <circle cx="21" cy="24" r="4.2" fill="var(--surface)" stroke="var(--kind-typescript)" strokeWidth="2.2" />
      <circle cx="43" cy="24" r="4.2" fill="var(--surface)" stroke="var(--kind-tsx)" strokeWidth="2.2" />
      <circle cx="32" cy="39" r="4.8" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />

      {/* Center pulse core */}
      {animated && (
        <circle
          cx="32"
          cy="39"
          r="8"
          stroke="var(--accent)"
          strokeWidth="1.2"
          strokeOpacity="0.45"
          className="animate-pulse-halo"
        />
      )}
    </svg>
  );
}
