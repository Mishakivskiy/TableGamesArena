/** Ambient neon game pieces for the synthwave dopamine shell. */
export function NeonDecor() {
  return (
    <div className="neon-decor" aria-hidden>
      <svg className="neon-piece neon-die neon-die-a" viewBox="0 0 64 64" fill="none">
        <path
          d="M12 22 L32 10 L52 22 L52 42 L32 54 L12 42 Z"
          stroke="url(#dieA)"
          strokeWidth="2.2"
          fill="rgba(90,40,180,0.25)"
        />
        <circle cx="24" cy="28" r="2.2" fill="#ff4de8" />
        <circle cx="32" cy="34" r="2.2" fill="#ff4de8" />
        <circle cx="40" cy="28" r="2.2" fill="#ff4de8" />
        <defs>
          <linearGradient id="dieA" x1="12" y1="10" x2="52" y2="54">
            <stop stopColor="#5ce1ff" />
            <stop offset="1" stopColor="#ff4de8" />
          </linearGradient>
        </defs>
      </svg>

      <svg className="neon-piece neon-die neon-die-b" viewBox="0 0 64 64" fill="none">
        <path
          d="M14 24 L32 12 L50 24 L50 44 L32 56 L14 44 Z"
          stroke="url(#dieB)"
          strokeWidth="2.2"
          fill="rgba(180,40,140,0.28)"
        />
        <circle cx="32" cy="30" r="2.2" fill="#c084fc" />
        <circle cx="26" cy="38" r="2.2" fill="#c084fc" />
        <circle cx="38" cy="38" r="2.2" fill="#c084fc" />
        <defs>
          <linearGradient id="dieB" x1="14" y1="12" x2="50" y2="56">
            <stop stopColor="#ff4de8" />
            <stop offset="1" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
      </svg>

      <svg className="neon-piece neon-pawn neon-pawn-a" viewBox="0 0 48 72" fill="none">
        <circle cx="24" cy="14" r="10" stroke="#ff4de8" strokeWidth="2.2" fill="rgba(255,77,232,0.18)" />
        <path
          d="M14 28 C14 22 34 22 34 28 L38 58 H10 Z"
          stroke="#c084fc"
          strokeWidth="2.2"
          fill="rgba(139,92,246,0.22)"
        />
        <ellipse cx="24" cy="60" rx="14" ry="5" stroke="#5ce1ff" strokeWidth="2" fill="rgba(92,225,255,0.12)" />
      </svg>

      <svg className="neon-piece neon-pawn neon-pawn-b" viewBox="0 0 48 72" fill="none">
        <circle cx="24" cy="14" r="10" stroke="#a78bfa" strokeWidth="2.2" fill="rgba(167,139,250,0.2)" />
        <path
          d="M14 28 C14 22 34 22 34 28 L38 58 H10 Z"
          stroke="#ff4de8"
          strokeWidth="2.2"
          fill="rgba(255,77,232,0.16)"
        />
        <ellipse cx="24" cy="60" rx="14" ry="5" stroke="#ff4de8" strokeWidth="2" fill="rgba(255,77,232,0.1)" />
      </svg>

      <svg className="neon-piece neon-chip" viewBox="0 0 72 72" fill="none">
        <circle cx="36" cy="36" r="28" stroke="#ff4de8" strokeWidth="3" fill="rgba(40,10,60,0.55)" />
        <circle cx="36" cy="36" r="18" stroke="#5ce1ff" strokeWidth="2" strokeDasharray="6 5" />
        <path
          d="M36 24c-4 0-7 3-7 7 0 6 7 11 7 11s7-5 7-11c0-4-3-7-7-7z"
          fill="#ff4de8"
        />
      </svg>

      <svg className="neon-piece neon-zig" viewBox="0 0 80 40" fill="none">
        <path
          d="M4 28 L20 8 L36 28 L52 8 L68 28"
          stroke="#ffb020"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <svg className="neon-piece neon-tri" viewBox="0 0 48 48" fill="none">
        <path d="M24 6 L42 40 H6 Z" stroke="#5ce1ff" strokeWidth="2.5" fill="rgba(92,225,255,0.12)" />
      </svg>

      <svg className="neon-piece neon-plus" viewBox="0 0 40 40" fill="none">
        <path d="M20 6 V34 M6 20 H34" stroke="#ff4de8" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </div>
  );
}
