"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n";
import type { Game } from "../engine";
import { leaders, scoreRows, teamClass } from "./helpers";

type ResultProps = {
  game: Game;
  starting: boolean;
  onPlayAgain: () => void;
  onLobby: () => void;
};

export function Result({ game, starting, onPlayAgain, onLobby }: ResultProps) {
  const t = useT();
  const rows = scoreRows(game).sort((a, b) => b.score - a.score);
  const top = leaders(rows);

  return (
    <div className="elias-screen-body whoami-result">
      <p className="elias-eyebrow">{t("whoAmI.result.title")}</p>
      <h1 className="elias-big-title">
        {top.length === 1
          ? t("whoAmI.result.winner", { name: top[0]!.name })
          : t("whoAmI.result.draw")}
      </h1>

      <ol className="whoami-result-list">
        {rows.map((row) => (
          <li key={row.key} className={teamClass(row.teamIndex)}>
            <span>{row.name}</span>
            <b>{row.score}</b>
          </li>
        ))}
      </ol>

      <div className="elias-actions">
        <button
          type="button"
          className="btn elias-btn-big"
          disabled={starting}
          onClick={onPlayAgain}
        >
          {starting ? t("whoAmI.lobby.starting") : t("whoAmI.result.playAgain")}
        </button>
        <button type="button" className="btn secondary" onClick={onLobby}>
          {t("whoAmI.result.toLobby")}
        </button>
        <Link href="/games/elias" className="btn secondary">
          {t("whoAmI.lobby.backGames")}
        </Link>
      </div>
    </div>
  );
}
