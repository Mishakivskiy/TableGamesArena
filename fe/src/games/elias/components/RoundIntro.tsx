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
  onContinue: () => void;
};

export function RoundIntro({
  round,
  roundCount,
  roundPosition,
  startTeamName,
  startTeamIndex,
  onContinue,
}: RoundIntroProps) {
  const t = useT();
  const prefix = roundI18nPrefix(round.kind);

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
  if (round.points.forbidden !== undefined) {
    scoring.push(
      t("elias.intro.pointsForbidden", {
        points: formatSigned(round.points.forbidden),
      }),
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
      <p className="elias-rule">{t(`${prefix}.rule`)}</p>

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
      </div>
    </div>
  );
}
