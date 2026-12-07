"use client";

import { useT } from "@/shared/i18n";
import { nowMs, teamClass, type EliasDispatch } from "./helpers";

type TurnReadyProps = {
  explainerName: string;
  teamIndex: 0 | 1;
  roundName: string;
  /** Short reminder shown under the name (timer length, words per turn…). */
  reminder: string;
  dispatch: EliasDispatch;
};

export function TurnReady({
  explainerName,
  teamIndex,
  roundName,
  reminder,
  dispatch,
}: TurnReadyProps) {
  const t = useT();

  return (
    <div className={`elias-screen-body elias-turn-ready ${teamClass(teamIndex)}`}>
      <p className="elias-eyebrow">{roundName}</p>
      <h1 className="elias-big-title">{explainerName}</h1>
      <p className="elias-rule">{reminder}</p>
      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          onClick={() => dispatch({ type: "ready", now: nowMs() })}
        >
          {t("elias.turnReady.ready")}
        </button>
      </div>
    </div>
  );
}
