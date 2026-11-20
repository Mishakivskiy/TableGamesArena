/** Master Builder hammer — neon outline SVG. */
export function HammerIcon({
  size = 18,
  className,
  title,
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={["tt-hammer-icon", className].filter(Boolean).join(" ")}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      {/* Head */}
      <path
        d="M6 8 L18 4 L22 10 L10 14 Z"
        fill="var(--accent-2)"
        fillOpacity="0.85"
        stroke="var(--accent-2)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Face plate */}
      <path
        d="M4 9 L8 7.5 L10 12.5 L6 14 Z"
        fill="var(--accent-hot)"
        fillOpacity="0.9"
        stroke="var(--accent-hot)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Handle */}
      <path
        d="M16 12 L26 28"
        stroke="var(--accent)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M16 12 L26 28"
        stroke="#fce7ff"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
