"use client";

import { useT } from "@/shared/i18n";
import {
  selectRoundScoreTable,
  selectTeamScores,
  selectWinner,
  type Game,
} from "../engine";
import { formatSigned, roundI18nPrefix, teamClass } from "./helpers";

type ResultProps = {
  game: Game;
  /** True once the game has been closed (GAME_END): buttons change meaning. */
  closed?: boolean;
  starting?: boolean;
  onNewGame: () => void;
  onClose: () => void;
};

export function Result({
  game,
  closed = false,
  starting = false,
  onNewGame,
  onClose,
}: ResultProps) {
  const t = useT();
  const winner = selectWinner(game);
  const totals = selectTeamScores(game);
  const rows = selectRoundScoreTable(game).map((row) => ({
    ...row,
    scores: [...row.scores] as [number, number],
  }));

  // Sudden-death points are logged under round 5; show them on their own row.
  const sudden: [number, number] = [0, 0];
  for (const ev of game.scoreLog) {
    if (ev.reason !== "SUDDEN_DEATH") continue;
    sudden[ev.teamIndex] += ev.delta;
    const row = rows.find((r) => r.roundNumber === ev.roundNumber);
    if (row) row.scores[ev.teamIndex] -= ev.delta;
  }
  const decidedBySudden = game.sudden !== undefined;

  return (
    <div className="elias-screen-body elias-result">
      <p className="elias-eyebrow">{t("elias.result.title")}</p>
      <h1
        className={`elias-big-title ${winner !== null ? teamClass(winner) : ""}`}
      >
        {winner === null
          ? t("elias.result.draw")
          : t("elias.result.winner", { team: game.teams[winner].name })}
      </h1>
      <p className="elias-result-score">
        <span className="elias-team-0">{totals[0]}</span>
        <span className="muted"> : </span>
        <span className="elias-team-1">{totals[1]}</span>
      </p>
      {decidedBySudden ? (
        <p className="muted">{t("elias.result.suddenNote")}</p>
      ) : null}

      <table className="elias-table">
        <thead>
          <tr>
            <th>{t("elias.result.roundHeader")}</th>
            <th className="elias-team-0">{game.teams[0].name}</th>
            <th className="elias-team-1">{game.teams[1].name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rules = game.rounds.find((r) => r.number === row.roundNumber);
            return (
              <tr key={row.roundNumber}>
                <th scope="row">
                  {rules ? t(`${roundI18nPrefix(rules.kind)}.name`) : row.roundNumber}
                </th>
                <td>{formatSigned(row.scores[0])}</td>
                <td>{formatSigned(row.scores[1])}</td>
              </tr>
            );
          })}
          {decidedBySudden ? (
            <tr>
              <th scope="row">{t("elias.result.suddenRow")}</th>
              <td>{formatSigned(sudden[0])}</td>
              <td>{formatSigned(sudden[1])}</td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t("elias.result.total")}</th>
            <td className="elias-total">{totals[0]}</td>
            <td className="elias-total">{totals[1]}</td>
          </tr>
        </tfoot>
      </table>

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          disabled={starting}
          onClick={onNewGame}
        >
          {t("elias.result.newGame")}
        </button>
        <button
          type="button"
          className="btn secondary elias-btn-big"
          disabled={starting}
          onClick={onClose}
        >
          {closed ? t("elias.result.toLobby") : t("elias.result.close")}
        </button>
      </div>
    </div>
  );
}
