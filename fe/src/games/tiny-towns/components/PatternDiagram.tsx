"use client";

import { useLocale, useT, cardName, cardText } from "@/shared/i18n";
import { ResourceIcon } from "../icons/ResourceIcon";
import type { CardInfoView, Resource } from "../types";
import { BuildingIcon } from "../icons/BuildingIcon";

type PatternDiagramProps = {
  card: CardInfoView;
  selectable?: boolean;
  selected?: boolean;
  matchCount?: number;
  onSelect?: () => void;
};

export function PatternDiagram({
  card,
  selectable = false,
  selected = false,
  matchCount = 0,
  onSelect,
}: PatternDiagramProps) {
  const t = useT();
  const { locale } = useLocale();
  const rows = card.pattern;
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const className = [
    "tt-card-info",
    selectable ? "selectable" : "",
    selected ? "selected" : "",
    matchCount > 0 ? "has-match" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const name = cardName(locale, card.id, card.name);
  const text = cardText(locale, card.id, card.text ?? "");
  const categoryKey = `categories.${card.category}`;
  const categoryLabel = t(categoryKey);
  const matchLabel =
    matchCount === 1
      ? t("tt.match", { n: matchCount })
      : t("tt.matches", { n: matchCount });

  const body = (
    <>
      <header className="tt-card-head">
        <BuildingIcon cardId={card.id} size={26} />
        <div>
          <strong>{name}</strong>
          <span className="muted"> {categoryLabel}</span>
          {matchCount > 0 && (
            <span className="tt-match-badge">{matchLabel}</span>
          )}
        </div>
      </header>
      <div
        className="tt-pattern"
        style={{ gridTemplateColumns: `repeat(${cols}, 1.85rem)` }}
      >
        {rows.map((row, ri) =>
          Array.from({ length: cols }, (_, ci) => {
            const cell = row[ci] ?? null;
            return (
              <div
                key={`${ri}-${ci}`}
                className={cell ? "tt-pattern-cell filled" : "tt-pattern-cell"}
              >
                {cell ? (
                  <ResourceIcon resource={cell as Resource} size={16} />
                ) : null}
              </div>
            );
          }),
        )}
      </div>
      {text && <p className="muted tt-card-text">{text}</p>}
      {card.needsFeeding && <p className="muted">{t("tt.needsFeeding")}</p>}
      {card.placementRule === "ANY_EMPTY_SQUARE" && (
        <p className="muted">{t("tt.anyEmpty")}</p>
      )}
    </>
  );

  if (!selectable) {
    return <article className={className}>{body}</article>;
  }

  return (
    <button type="button" className={className} onClick={onSelect}>
      {body}
    </button>
  );
}
