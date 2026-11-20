type BuildingIconProps = {
  cardId: string;
  size?: number;
  className?: string;
};

function categoryOf(cardId: string): string {
  if (cardId === "COTTAGE") return "cottage";
  if (
    ["FARM", "GRANARY", "ORCHARD", "GREENHOUSE"].includes(cardId)
  ) {
    return "red";
  }
  if (["FOUNTAIN", "MILLSTONE", "SHED", "WELL"].includes(cardId)) return "grey";
  if (["ABBEY", "CHAPEL", "CLOISTER", "TEMPLE"].includes(cardId)) return "orange";
  if (["ALMSHOUSE", "FEAST_HALL", "INN", "TAVERN"].includes(cardId))
    return "green";
  if (["BAKERY", "MARKET", "TAILOR", "THEATER"].includes(cardId))
    return "yellow";
  if (["BANK", "FACTORY", "TRADING_POST", "WAREHOUSE"].includes(cardId))
    return "black";
  return "monument";
}

const FILL: Record<string, string> = {
  cottage: "var(--tt-cat-cottage)",
  red: "var(--tt-cat-red)",
  grey: "var(--tt-cat-grey)",
  orange: "var(--tt-cat-orange)",
  green: "var(--tt-cat-green)",
  yellow: "var(--tt-cat-yellow)",
  black: "var(--tt-cat-black)",
  monument: "var(--tt-cat-monument)",
};

/** Original building silhouettes tinted by Tiny Towns category. */
export function BuildingIcon({
  cardId,
  size = 28,
  className,
}: BuildingIconProps) {
  const cat = categoryOf(cardId);
  const stroke = FILL[cat] ?? FILL.monument;
  // Always 2 letters so FARM/FOUNTAIN/FACTORY are not all "F".
  const label = cardId.replace(/_/g, "").slice(0, 2).toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={["tt-building-icon", className].filter(Boolean).join(" ")}
      aria-hidden
    >
      <path
        d="M6 14 L16 6 L26 14 V26 H6 Z"
        fill={stroke}
        fillOpacity="0.55"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect
        x="13"
        y="18"
        width="6"
        height="8"
        rx="0.5"
        fill={stroke}
        fillOpacity="0.85"
        stroke={stroke}
        strokeWidth="1.2"
      />
      <text
        x="16"
        y="16"
        textAnchor="middle"
        fontSize="8"
        fontWeight="700"
        fill="#0a0612"
        fontFamily="var(--font-display), sans-serif"
      >
        {label}
      </text>
    </svg>
  );
}
