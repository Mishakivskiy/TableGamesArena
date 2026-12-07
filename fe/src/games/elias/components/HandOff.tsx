"use client";

import { useT } from "@/shared/i18n";
import { teamClass, type EliasDispatch } from "./helpers";

type HandOffProps = {
  explainerName: string;
  teamName: string;
  teamIndex: 0 | 1;
  /** Show "Not {name}? Swap explainer" (only meaningful for teams with 2+ players). */
  canSwap: boolean;
  /** Round 4: remind guessers to look away. */
  guessersLookAway?: boolean;
  dispatch: EliasDispatch;
};

/** Words are never rendered on this screen. */
export function HandOff({
  explainerName,
  teamName,
  teamIndex,
  canSwap,
  guessersLookAway,
  dispatch,
}: HandOffProps) {
  const t = useT();

  return (
    <div
      className={`elias-screen-body elias-hand-off ${teamClass(teamIndex)}`}
    >
      <p className="elias-eyebrow">{t("elias.handOff.give")}</p>
      <h1 className="elias-hand-off-name">{explainerName}</h1>
      <p className="elias-hand-off-team">{teamName}</p>
      {guessersLookAway ? (
        <p className="notice">{t("elias.handOff.lookAway")}</p>
      ) : null}

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          onClick={() => dispatch({ type: "handOffAck" })}
        >
          {t("elias.handOff.iAm", { name: explainerName })}
        </button>
        {canSwap ? (
          <button
            type="button"
            className="btn secondary"
            onClick={() => dispatch({ type: "swapExplainer" })}
          >
            {t("elias.handOff.swap", { name: explainerName })}
          </button>
        ) : null}
      </div>
    </div>
  );
}
