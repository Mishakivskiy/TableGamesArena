"use client";

import type { Game } from "../engine";
import { scoreRows, teamClass } from "./helpers";

export function Scoreboard({ game }: { game: Game }) {
  return (
    <ul className="whoami-scoreboard">
      {scoreRows(game).map((row) => (
        <li key={row.key} className={teamClass(row.teamIndex)}>
          <span className="whoami-scoreboard-name">{row.name}</span>
          <b>{row.score}</b>
        </li>
      ))}
    </ul>
  );
}
