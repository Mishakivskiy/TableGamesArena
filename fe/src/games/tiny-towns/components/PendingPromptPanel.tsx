"use client";

import { useMemo, useState } from "react";
import { cardName, useLocale, useT } from "@/shared/i18n";
import { ResourceIcon } from "../icons/ResourceIcon";
import {
  RESOURCES,
  type CardInfoView,
  type CellView,
  type PendingPrompt,
  type Resource,
} from "../types";

type PendingPromptPanelProps = {
  prompt: PendingPrompt;
  town: CellView[][];
  cards: CardInfoView[];
  sendCommand: (type: string, payload: unknown) => void;
};

export function PendingPromptPanel({
  prompt,
  town,
  cards,
  sendCommand,
}: PendingPromptPanelProps) {
  const t = useT();
  const { locale } = useLocale();
  const resourceLabel = (r: Resource) => t(`resources.${r}`);
  const labelForId = (id: string) =>
    cardName(locale, id, cards.find((c) => c.id === id)?.name ?? id);

  const activeIds = useMemo(
    () => cards.filter((c) => c.category !== "MONUMENT").map((c) => c.id),
    [cards],
  );

  const buildings = useMemo(() => {
    const out: Array<{ buildingId: string; cardId: string; row: number; col: number }> =
      [];
    town.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell.kind === "BUILDING") {
          out.push({
            buildingId: cell.buildingId,
            cardId: cell.cardId,
            row: r,
            col: c,
          });
        }
      }),
    );
    return out;
  }, [town]);

  const empties = useMemo(() => {
    const out: Array<{ row: number; col: number }> = [];
    town.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell.kind === "EMPTY") out.push({ row: r, col: c });
      }),
    );
    return out;
  }, [town]);

  const [architectPicks, setArchitectPicks] = useState<
    Array<{ buildingId: string; newCardId: string }>
  >([]);
  const [groveCardId, setGroveCardId] = useState<string>(activeIds[0] ?? "COTTAGE");
  const [groveAt, setGroveAt] = useState<{ row: number; col: number } | null>(
    empties[0] ?? null,
  );
  const [opaleye, setOpaleye] = useState<string[]>([]);

  if (prompt.kind === "FACTORY_RESOURCE" || prompt.kind === "BANK_RESOURCE") {
    return (
      <div className="tt-panel stack">
        <h2 className="card-title">
          {t("tt.chooseResourceFor", {
            target:
              prompt.kind === "FACTORY_RESOURCE"
                ? t("tt.factory")
                : t("tt.bank"),
          })}
        </h2>
        <div className="tt-resource-row">
          {RESOURCES.map((r) => (
            <button
              key={r}
              type="button"
              className="btn tt-resource-btn"
              onClick={() =>
                sendCommand("tt/monument-immediate", {
                  kind:
                    prompt.kind === "FACTORY_RESOURCE"
                      ? "factory-resource"
                      : "bank-resource",
                  resource: r,
                })
              }
            >
              <ResourceIcon resource={r} size={26} />
              {resourceLabel(r)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (prompt.kind === "ARCHITECT_REPLACE") {
    return (
      <div className="tt-panel stack">
        <h2 className="card-title">{t("tt.architectsGuild")}</h2>
        <p className="muted">{t("tt.architectsHint")}</p>
        <ul className="tt-scores">
          {buildings.map((b) => {
            const picked = architectPicks.find((p) => p.buildingId === b.buildingId);
            return (
              <li key={b.buildingId} className="row" style={{ flexWrap: "wrap" }}>
                <span>
                  {labelForId(b.cardId)} @ {b.row},{b.col}
                </span>
                <select
                  value={picked?.newCardId ?? ""}
                  onChange={(e) => {
                    const newCardId = e.target.value;
                    setArchitectPicks((prev) => {
                      const without = prev.filter(
                        (p) => p.buildingId !== b.buildingId,
                      );
                      if (!newCardId) return without;
                      if (without.length >= 2 && !picked) return prev;
                      return [...without, { buildingId: b.buildingId, newCardId }];
                    });
                  }}
                >
                  <option value="">{t("tt.keep")}</option>
                  {activeIds.map((id) => (
                    <option key={id} value={id}>
                      {labelForId(id)}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() =>
              sendCommand("tt/monument-immediate", {
                kind: "architect-replace",
                replacements: architectPicks.slice(0, 2),
              })
            }
          >
            {t("tt.confirmReplacements")}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() =>
              sendCommand("tt/monument-immediate", { kind: "skip" })
            }
          >
            {t("tt.skip")}
          </button>
        </div>
      </div>
    );
  }

  if (prompt.kind === "GROVE_PLACE") {
    return (
      <div className="tt-panel stack">
        <h2 className="card-title">{t("tt.groveUniversity")}</h2>
        <p className="muted">{t("tt.groveHint")}</p>
        <div className="row">
          <select
            value={groveCardId}
            onChange={(e) => setGroveCardId(e.target.value)}
          >
            {activeIds.map((id) => (
              <option key={id} value={id}>
                {labelForId(id)}
              </option>
            ))}
          </select>
          <select
            value={groveAt ? `${groveAt.row},${groveAt.col}` : ""}
            onChange={(e) => {
              const [row, col] = e.target.value.split(",").map(Number);
              setGroveAt({ row: row!, col: col! });
            }}
          >
            {empties.map((c) => (
              <option key={`${c.row}-${c.col}`} value={`${c.row},${c.col}`}>
                {c.row},{c.col}
              </option>
            ))}
          </select>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={!groveAt || empties.length === 0}
            onClick={() =>
              groveAt &&
              sendCommand("tt/monument-immediate", {
                kind: "grove-place",
                cardId: groveCardId,
                placeAt: groveAt,
              })
            }
          >
            {t("tt.placeBuilding")}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() =>
              sendCommand("tt/monument-immediate", { kind: "skip" })
            }
          >
            {t("tt.skip")}
          </button>
        </div>
      </div>
    );
  }

  if (prompt.kind === "OPALEYE_PICK") {
    return (
      <div className="tt-panel stack">
        <h2 className="card-title">{t("tt.opaleye")}</h2>
        <p className="muted">{t("tt.opaleyePick")}</p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          {activeIds.map((id) => {
            const on = opaleye.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={on ? "btn" : "btn secondary"}
                onClick={() =>
                  setOpaleye((prev) => {
                    if (prev.includes(id)) return prev.filter((x) => x !== id);
                    if (prev.length >= 3) return prev;
                    return [...prev, id];
                  })
                }
              >
                {labelForId(id)}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="btn"
          disabled={opaleye.length !== 3}
          onClick={() =>
            sendCommand("tt/monument-immediate", {
              kind: "opaleye-pick",
              cardIds: opaleye,
            })
          }
        >
          {t("tt.confirmPicks")}
        </button>
      </div>
    );
  }

  if (prompt.kind === "OPALEYE_PLACE") {
    return (
      <div className="tt-panel stack">
        <h2 className="card-title">
          {t("tt.opaleyePlace", { card: labelForId(prompt.cardId) })}
        </h2>
        <p className="muted">{t("tt.opaleyePlaceHint")}</p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          {empties.map((c) => (
            <button
              key={`${c.row}-${c.col}`}
              type="button"
              className="btn"
              onClick={() =>
                sendCommand("tt/monument-immediate", {
                  kind: "opaleye-place",
                  placeAt: c,
                })
              }
            >
              {c.row},{c.col}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
