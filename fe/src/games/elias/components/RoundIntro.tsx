"use client";

import { useT } from "@/shared/i18n";
import { hasSharedTurnClock, type RoundRules } from "../engine";
import { formatSigned, roundI18nPrefix, teamClass } from "./helpers";

type RoundIntroProps = {
  round: RoundRules;
  roundCount: number;
  roundPosition: number;
  startTeamName: string;
  startTeamIndex: 0 | 1;
  /** Taboo: how many forbidden words are shown this game. */
  tabooForbiddenCount?: number;
  /** First intro only — return to lobby with settings kept. */
  onBack?: () => void;
  onContinue: () => void;
};

export function RoundIntro({
  round,
  roundCount,
  roundPosition,
  startTeamName,
  startTeamIndex,
  tabooForbiddenCount = 4,
  onBack,
  onContinue,
}: RoundIntroProps) {
  const t = useT();
  const prefix = roundI18nPrefix(round.kind);
  const rule =
    round.kind === "TABOO"
      ? t(`${prefix}.rule`, { count: tabooForbiddenCount })
      : t(`${prefix}.rule`);

  const timerLine = hasSharedTurnClock(round)
    ? t("elias.intro.timerTurnUnlimited", {
        seconds: round.turnSeconds ?? 111,
      })
    : round.mode === "WORD_TIMER"
      ? t("elias.intro.timerWord", {
          seconds: round.wordSeconds ?? 0,
          count: round.wordsPerTurn ?? 1,
        })
      : t("elias.intro.timerTurn", { seconds: round.turnSeconds ?? 0 });

  const scoring: string[] = [
    t("elias.intro.pointsGuessed", { points: formatSigned(round.points.guessed) }),
  ];
  if (round.canSkip) {
    scoring.push(
      t("elias.intro.pointsSkipped", { points: formatSigned(round.points.skipped) }),
    );
  }
  if (round.mode === "WORD_TIMER") {
    scoring.push(
      t("elias.intro.pointsNotGuessed", {
        points: formatSigned(round.points.notGuessed ?? 0),
      }),
    );
  }

  return (
    <div className="elias-screen-body elias-intro">
      <p className="elias-eyebrow">
        {t("elias.intro.roundOf", { n: roundPosition, total: roundCount })}
      </p>
      <h1 className="elias-big-title">{t(`${prefix}.name`)}</h1>
      <p className="elias-rule">{rule}</p>

      <ul className="elias-facts">
        <li>
          <span className="elias-fact-label">{t("elias.intro.timerLabel")}</span>
          <span>{timerLine}</span>
        </li>
        <li>
          <span className="elias-fact-label">{t("elias.intro.scoringLabel")}</span>
          <span>{scoring.join(" · ")}</span>
        </li>
        <li>
          <span className="elias-fact-label">{t("elias.intro.startsLabel")}</span>
          <span className={teamClass(startTeamIndex)}>{startTeamName}</span>
        </li>
      </ul>

      <div className="elias-actions">
        <button type="button" className="btn elias-btn-big" onClick={onContinue}>
          {t("elias.common.continue")}
        </button>
        {onBack ? (
          <button
            type="button"
            className="btn secondary elias-btn-big"
            onClick={onBack}
          >
            {t("elias.intro.backToLobby")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
