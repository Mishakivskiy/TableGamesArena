"use client";

import { useT } from "@/shared/i18n";
import {
  ALL_ROUND_KINDS,
  DEFAULT_ROUND_REPEAT,
  DEFAULT_TABOO_FORBIDDEN,
  MAX_ROUND_COUNT,
  MAX_TABOO_FORBIDDEN,
  MIN_TABOO_FORBIDDEN,
  buildRoundPlan,
  defaultRoundCounts,
  enabledRoundsFromCounts,
  type DifficultyShift,
  type RoundKind,
} from "../engine";
import { roundI18nPrefix } from "./helpers";
import { RoundCountRange } from "./RoundCountRange";
import type { PartyOptions } from "../multi/api";

const DIFFICULTIES: Array<{ value: DifficultyShift; key: string }> = [
  { value: -1, key: "easier" },
  { value: 0, key: "normal" },
  { value: 1, key: "harder" },
];

type MultiPartySettingsProps = {
  options: PartyOptions;
  editable: boolean;
  onChange: (next: PartyOptions) => void;
};

export function MultiPartySettings({
  options,
  editable,
  onChange,
}: MultiPartySettingsProps) {
  const t = useT();
  const enabledRounds = enabledRoundsFromCounts(options.roundCounts);
  const partyPlan = buildRoundPlan({
    roundCounts: options.roundCounts,
    enabledRounds,
    drawingEnabled: enabledRounds.includes("DRAWING"),
  });
  const partyPlanLabel =
    partyPlan.length === 0
      ? t("elias.lobby.partyPlanEmpty")
      : ALL_ROUND_KINDS.filter((k) => (options.roundCounts[k] ?? 0) > 0)
          .map(
            (k) =>
              `${t(`${roundI18nPrefix(k)}.name`)} ×${options.roundCounts[k]}`,
          )
          .join(" · ");

  const patch = (partial: Partial<PartyOptions>) => {
    if (!editable) return;
    onChange({ ...options, ...partial });
  };

  const setRoundCount = (kind: RoundKind, value: number) => {
    patch({
      roundCounts: { ...options.roundCounts, [kind]: value },
    });
  };

  const onlyThisRound = (kind: RoundKind) => {
    const next = {} as Record<RoundKind, number>;
    for (const k of ALL_ROUND_KINDS) next[k] = k === kind ? 1 : 0;
    patch({ roundCounts: next });
  };

  const applyStandard = () => {
    patch({
      roundCounts: defaultRoundCounts(ALL_ROUND_KINDS, DEFAULT_ROUND_REPEAT),
      tabooForbiddenCount: DEFAULT_TABOO_FORBIDDEN,
      difficultyShift: 0,
    });
  };

  return (
    <div className="stack">
      <fieldset className="elias-fieldset">
        <legend>{t("elias.multi.teamNames")}</legend>
        <label className="stack">
          <span className="muted">{t("elias.lobby.team", { n: 1 })}</span>
          <input
            value={options.teamNames[0]}
            maxLength={24}
            disabled={!editable}
            onChange={(e) =>
              patch({
                teamNames: [e.target.value, options.teamNames[1]],
              })
            }
          />
        </label>
        <label className="stack">
          <span className="muted">{t("elias.lobby.team", { n: 2 })}</span>
          <input
            value={options.teamNames[1]}
            maxLength={24}
            disabled={!editable}
            onChange={(e) =>
              patch({
                teamNames: [options.teamNames[0], e.target.value],
              })
            }
          />
        </label>
      </fieldset>

      <fieldset className="elias-fieldset">
        <legend>{t("elias.lobby.difficulty")}</legend>
        <div
          className="elias-seg"
          role="radiogroup"
          aria-label={t("elias.lobby.difficulty")}
        >
          {DIFFICULTIES.map((d) => (
            <button
              key={d.value}
              type="button"
              role="radio"
              aria-checked={options.difficultyShift === d.value}
              className={options.difficultyShift === d.value ? "is-active" : ""}
              disabled={!editable}
              onClick={() => patch({ difficultyShift: d.value })}
            >
              {t(`elias.lobby.difficulty_${d.key}`)}
            </button>
          ))}
        </div>
        <p className="muted elias-hint">{t("elias.lobby.difficultyHint")}</p>
      </fieldset>

      <fieldset className="elias-fieldset">
        <legend>{t("elias.lobby.rounds")}</legend>
        <p className="muted elias-hint">{t("elias.multi.roundsHint")}</p>
        {editable ? (
          <div className="elias-party-presets">
            <button
              type="button"
              className="btn secondary"
              onClick={applyStandard}
            >
              {t("elias.lobby.presetStandard", { n: DEFAULT_ROUND_REPEAT })}
            </button>
          </div>
        ) : null}
        <div className="elias-round-sliders">
          {ALL_ROUND_KINDS.map((kind, index) => {
            const count = options.roundCounts[kind] ?? 0;
            return (
              <div key={kind} className="elias-round-slider">
                <div className="elias-round-slider-head">
                  <span className="elias-round-check-title">
                    {t("elias.lobby.roundN", { n: index + 1 })}{" "}
                    {t(`${roundI18nPrefix(kind)}.name`)}
                  </span>
                  {editable ? (
                    <button
                      type="button"
                      className="btn secondary elias-only-this"
                      onClick={() => onlyThisRound(kind)}
                    >
                      {t("elias.lobby.onlyThis")}
                    </button>
                  ) : null}
                </div>
                {kind === "DRAWING" ? (
                  <small className="muted">{t("elias.lobby.drawingHint")}</small>
                ) : null}
                {kind === "TURKISH" ? (
                  <small className="muted">{t("elias.lobby.turkishHint")}</small>
                ) : null}
                <RoundCountRange
                  value={count}
                  max={MAX_ROUND_COUNT}
                  disabled={!editable}
                  label={t("elias.lobby.roundCountLabel", {
                    n: index + 1,
                    name: t(`${roundI18nPrefix(kind)}.name`),
                  })}
                  onCommit={(n) => setRoundCount(kind, n)}
                />
              </div>
            );
          })}
        </div>
        <p className="elias-party-plan" aria-live="polite">
          <strong>
            {t("elias.lobby.partyPlan", { total: partyPlan.length })}
          </strong>
          <span className="elias-party-plan-detail muted">
            {" "}
            · {partyPlanLabel}
          </span>
        </p>
      </fieldset>

      {(options.roundCounts.TABOO ?? 0) > 0 ? (
        <fieldset className="elias-fieldset">
          <legend>{t("elias.lobby.tabooWords")}</legend>
          <p className="muted elias-hint">{t("elias.lobby.tabooWordsHint")}</p>
          <RoundCountRange
            value={options.tabooForbiddenCount}
            min={MIN_TABOO_FORBIDDEN}
            max={MAX_TABOO_FORBIDDEN}
            disabled={!editable}
            label={t("elias.lobby.tabooWordsLabel")}
            onCommit={(n) => patch({ tabooForbiddenCount: n })}
          />
        </fieldset>
      ) : null}

      {!editable ? (
        <p className="muted elias-hint">{t("elias.multi.hostEditsSettings")}</p>
      ) : null}
    </div>
  );
}
