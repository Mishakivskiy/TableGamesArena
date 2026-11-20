import type { Resource } from "../types";

type ResourceIconProps = {
  resource: Resource;
  size?: number;
  className?: string;
};

const TINT: Record<Resource, string> = {
  WOOD: "var(--tt-wood)",
  WHEAT: "var(--tt-wheat)",
  BRICK: "var(--tt-brick)",
  GLASS: "var(--tt-glass)",
  STONE: "var(--tt-stone)",
};

/** Original inline SVGs — free to use in this project. */
export function ResourceIcon({
  resource,
  size = 28,
  className,
}: ResourceIconProps) {
  const stroke = TINT[resource];
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 32 32",
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    className: ["tt-resource-icon", className].filter(Boolean).join(" "),
    "aria-hidden": true as const,
  };

  switch (resource) {
    case "WOOD":
      return (
        <svg {...common}>
          <path
            d="M16 3 L23 14 L19.5 14 L21.5 29 H10.5 L12.5 14 H9 Z"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill={stroke}
            fillOpacity="0.55"
          />
          <path
            d="M13.5 20 H18.5"
            stroke="#0a0612"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      );
    case "WHEAT":
      return (
        <svg {...common}>
          <path
            d="M16 29 V9"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M16 11 C11 8.5 10 4 13.5 2.5 C14.5 7 15.5 9.5 16 11 Z"
            fill={stroke}
            fillOpacity="0.7"
            stroke={stroke}
            strokeWidth="1.2"
          />
          <path
            d="M16 11 C21 8.5 22 4 18.5 2.5 C17.5 7 16.5 9.5 16 11 Z"
            fill={stroke}
            fillOpacity="0.7"
            stroke={stroke}
            strokeWidth="1.2"
          />
          <path
            d="M16 18 C10.5 16.5 9.5 12 13 10 C14 14.5 15 17 16 18 Z"
            fill={stroke}
            fillOpacity="0.65"
            stroke={stroke}
            strokeWidth="1.2"
          />
          <path
            d="M16 18 C21.5 16.5 22.5 12 19 10 C18 14.5 17 17 16 18 Z"
            fill={stroke}
            fillOpacity="0.65"
            stroke={stroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    case "BRICK":
      return (
        <svg {...common}>
          <rect
            x="4"
            y="7"
            width="11"
            height="7"
            rx="1.5"
            fill={stroke}
            fillOpacity="0.7"
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect
            x="17"
            y="7"
            width="11"
            height="7"
            rx="1.5"
            fill={stroke}
            fillOpacity="0.7"
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect
            x="9"
            y="15.5"
            width="14"
            height="7"
            rx="1.5"
            fill={stroke}
            fillOpacity="0.75"
            stroke={stroke}
            strokeWidth="1.4"
          />
          <rect
            x="5"
            y="24"
            width="10"
            height="5"
            rx="1.2"
            fill={stroke}
            fillOpacity="0.55"
            stroke={stroke}
            strokeWidth="1.2"
          />
          <rect
            x="17"
            y="24"
            width="10"
            height="5"
            rx="1.2"
            fill={stroke}
            fillOpacity="0.55"
            stroke={stroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    case "GLASS":
      return (
        <svg {...common}>
          <path
            d="M16 3 L27 16 L16 29 L5 16 Z"
            fill={stroke}
            fillOpacity="0.45"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M16 9 L21 16 L16 23 L11 16 Z"
            fill={stroke}
            fillOpacity="0.75"
            stroke={stroke}
            strokeWidth="1.2"
          />
        </svg>
      );
    case "STONE":
      return (
        <svg {...common}>
          <path
            d="M6 20 L10 9 L18 7 L27 14 L25 25 L11 27 Z"
            fill={stroke}
            fillOpacity="0.65"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M11 16 L17 13.5 L22 18"
            stroke="#0a0612"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.4"
          />
        </svg>
      );
  }
}
