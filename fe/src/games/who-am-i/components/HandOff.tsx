"use client";

import { useT } from "@/shared/i18n";
import type { Game } from "../engine";
import { teamClass } from "./helpers";
import { Scoreboard } from "./Scoreboard";

type HandOffProps = {
  game: Game;
  onContinue: () => void;
  onBack: () => void;
};

/** Name the next guesser; the card is never rendered here. */
export function HandOff({ game, onContinue, onBack }: HandOffProps) {
  const t = useT();
  const turn = game.turn;
  if (!turn) return null;
  const seat = game.seats[turn.seatIndex];
  const team = turn.teamIndex != null ? game.teams?.[turn.teamIndex] : null;

  return (
    <div className={`elias-screen-body whoami-step ${teamClass(turn.teamIndex)}`}>
      <p className="elias-eyebrow">
        {t("whoAmI.handOff.turnOf", {
          n: game.turnIndex + 1,
          total: game.turnsTotal,
        })}
      </p>
      <p className="elias-eyebrow">{t("whoAmI.handOff.pass")}</p>
      <h1 className="elias-big-title">{seat?.name}</h1>
      {team ? (
        <p className="whoami-step-team">
          {t("whoAmI.handOff.team", { team: team.name })}
        </p>
      ) : null}

      <Scoreboard game={game} />

      <div className="elias-actions">
        <button type="button" className="btn elias-btn-big" onClick={onContinue}>
          {t("whoAmI.handOff.continue")}
        </button>
        <button type="button" className="btn secondary" onClick={onBack}>
          {t("whoAmI.handOff.back")}
        </button>
      </div>
    </div>
  );
}

type ForeheadProps = {
  tiltEnabled: boolean;
  onReady: () => void;
  onBack: () => void;
};

export function Forehead({ tiltEnabled, onReady, onBack }: ForeheadProps) {
  const t = useT();
  return (
    <div className="elias-screen-body whoami-step">
      <h1 className="elias-big-title">{t("whoAmI.handOff.place")}</h1>
      <p className="elias-rule">{t("whoAmI.handOff.placeHint")}</p>
      {tiltEnabled ? (
        <p className="muted whoami-step-hint">{t("whoAmI.lobby.subtitle")}</p>
      ) : null}
      <div className="elias-actions">
        <button type="button" className="btn elias-btn-big" onClick={onReady}>
          {t("whoAmI.handOff.continue")}
        </button>
        <button type="button" className="btn secondary" onClick={onBack}>
          {t("whoAmI.handOff.back")}
        </button>
      </div>
    </div>
  );
}
