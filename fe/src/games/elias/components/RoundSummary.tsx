"use client";

import { useT } from "@/shared/i18n";
import {
  selectRoundScoreTable,
  selectTeamScores,
  type Game,
} from "../engine";
import { formatSigned, roundI18nPrefix, teamClass } from "./helpers";

type RoundSummaryProps = {
  game: Game;
  isLastRound: boolean;
  /** Next round's pack may still be downloading. */
  continueDisabled?: boolean;
  onContinue: () => void;
};

export function RoundSummary({
  game,
  isLastRound,
  continueDisabled,
  onContinue,
}: RoundSummaryProps) {
  const t = useT();
  const round = game.rounds[game.roundIndex];
  const table = selectRoundScoreTable(game);
  const thisRound = table[game.roundIndex]?.scores ?? [0, 0];
  const totals = selectTeamScores(game);
  const leader = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1;

  return (
    <div className="elias-screen-body elias-summary">
      <p className="elias-eyebrow">
        {t("elias.summary.title", {
          round: round ? t(`${roundI18nPrefix(round.kind)}.name`) : "",
        })}
      </p>

      <table className="elias-table">
        <thead>
          <tr>
            <th />
            <th>{t("elias.summary.thisRound")}</th>
            <th>{t("elias.summary.total")}</th>
          </tr>
        </thead>
        <tbody>
          {([0, 1] as const).map((team) => (
            <tr key={team} className={teamClass(team)}>
              <th scope="row">{game.teams[team].name}</th>
              <td>{formatSigned(thisRound[team])}</td>
              <td className="elias-total">{totals[team]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="elias-rule">
        {leader === null
          ? t("elias.summary.tied")
          : t("elias.summary.leader", { team: game.teams[leader].name })}
      </p>

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          disabled={continueDisabled}
          onClick={onContinue}
        >
          {isLastRound ? t("elias.summary.toResult") : t("elias.summary.nextRound")}
        </button>
      </div>
    </div>
  );
}
