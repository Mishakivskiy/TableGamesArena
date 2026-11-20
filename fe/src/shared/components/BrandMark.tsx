export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 72"
      fill="none"
      aria-hidden
      className="brand-mark"
    >
      <circle cx="24" cy="14" r="10" stroke="#ff4de8" strokeWidth="3" fill="rgba(255,77,232,0.25)" />
      <path
        d="M14 28 C14 22 34 22 34 28 L38 58 H10 Z"
        stroke="#c084fc"
        strokeWidth="3"
        fill="rgba(139,92,246,0.28)"
      />
      <ellipse
        cx="24"
        cy="60"
        rx="14"
        ry="5"
        stroke="#5ce1ff"
        strokeWidth="2.5"
        fill="rgba(92,225,255,0.18)"
      />
    </svg>
  );
}
