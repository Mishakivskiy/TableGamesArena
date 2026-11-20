"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { cardName, useLocale, useT } from "@/shared/i18n";
import { useTinyTownsSocket } from "../hooks/useTinyTownsSocket";
import {
  RESOURCES,
  cellKey,
  type BuildCardOption,
  type BuildMatchOption,
  type CellRef,
  type PlayerLabel,
  type Resource,
} from "../types";
import { HammerIcon } from "../icons/HammerIcon";
import { ResourceIcon } from "../icons/ResourceIcon";
import { bankBannedFromTown } from "../placeAlts";
import { PatternDiagram } from "./PatternDiagram";
import {
  PlaceAltPanel,
  type PlaceAltMode,
} from "./PlaceAltPanel";
import { PendingPromptPanel } from "./PendingPromptPanel";
import { TownGrid } from "./TownGrid";

type TinyTownsBoardProps = {
  roomId: string;
  playerId: string;
  joinCode: string;
  playerLabels: PlayerLabel[];
  onEndParty?: () => void;
  isHost?: boolean;
};

export function TinyTownsBoard({
  roomId,
  playerId,
  joinCode,
  playerLabels,
  onEndParty,
  isHost,
}: TinyTownsBoardProps) {
  const t = useT();
  const { locale } = useLocale();
  const resourceLabel = useCallback(
    (r: Resource) => t(`resources.${r}`),
    [t],
  );
  const { status, view, lastError, sendCommand } = useTinyTownsSocket(
    roomId,
    playerId,
    true,
  );
  const labelCard = (cardId: string) =>
    cardName(
      locale,
      cardId,
      view?.cards.find((c) => c.id === cardId)?.name ?? cardId,
    );
  const [selected, setSelected] = useState<CellRef | null>(null);
  const [buildCardId, setBuildCardId] = useState<string | null>(null);
  const [buildMatch, setBuildMatch] = useState<BuildMatchOption | null>(null);
  const [freeChoiceResource, setFreeChoiceResource] = useState<Resource | null>(
    null,
  );
  const [placeAlt, setPlaceAlt] = useState<PlaceAltMode | null>(null);
  const [expandedOppId, setExpandedOppId] = useState<string | null>(null);
  const [patternsOpen, setPatternsOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(false);

  const labelById = useMemo(() => {
    const map = new Map(playerLabels.map((p) => [p.id, p]));
    return map;
  }, [playerLabels]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setIsNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const youAreMB = view?.masterBuilderPlayerId === playerId;
  const youAreMayor = view?.mayorPlayerId === playerId;
  const isFreeChoice = view?.resourceSource?.kind === "FREE_CHOICE";
  const town = view?.you?.town;
  const bankBanned = useMemo(
    () => (town ? bankBannedFromTown(town) : new Set<Resource>()),
    [town],
  );

  useEffect(() => {
    if (!isFreeChoice) setFreeChoiceResource(null);
  }, [isFreeChoice, view?.round]);

  useEffect(() => {
    setPlaceAlt(null);
  }, [view?.round, view?.namedResource]);

  const namedByOther = useMemo(() => {
    if (!view?.resourceSource) return false;
    const src = view.resourceSource;
    if (src.kind === "MASTER_BUILDER") return src.playerId !== playerId;
    return src.kind === "MAYOR_DECK" || src.kind === "SOLO_FACE_UP";
  }, [view?.resourceSource, playerId]);
  const canBuild =
    view?.phase === "BUILD" &&
    Boolean(view.you) &&
    !view.you?.buildClosed &&
    !view.pendingPrompt;

  const placeResource =
    view?.phase === "PLACE"
      ? isFreeChoice
        ? freeChoiceResource
        : view.namedResource
      : null;
  const mustPlace =
    view?.phase === "PLACE" &&
    Boolean(view.you) &&
    !view.you?.placedThisRound &&
    !view.pendingPrompt &&
    Boolean(placeResource) &&
    !placeAlt;
  const placeWaiting =
    view?.phase === "PLACE" &&
    Boolean(view.you?.placedThisRound) &&
    Boolean(view.namedResource || isFreeChoice);

  const matchCountByCard = useMemo(() => {
    const map = new Map<string, number>();
    for (const opt of view?.buildOptions ?? []) {
      map.set(opt.cardId, opt.matches.length);
    }
    return map;
  }, [view?.buildOptions]);

  const selectedCardOption = useMemo(
    () => view?.buildOptions.find((o) => o.cardId === buildCardId) ?? null,
    [view?.buildOptions, buildCardId],
  );

  useEffect(() => {
    if (!canBuild) {
      setBuildCardId(null);
      setBuildMatch(null);
      return;
    }
    if (buildCardId && !selectedCardOption) {
      setBuildCardId(null);
      setBuildMatch(null);
    }
  }, [canBuild, buildCardId, selectedCardOption]);

  const highlightKeys = useMemo(() => {
    const keys = new Set<string>();
    if (buildMatch) {
      for (const c of buildMatch.patternCells) keys.add(cellKey(c));
      return keys;
    }
    if (selectedCardOption) {
      for (const m of selectedCardOption.matches) {
        for (const c of m.patternCells) keys.add(cellKey(c));
      }
    }
    return keys;
  }, [buildMatch, selectedCardOption]);

  const placeKeys = useMemo(() => {
    const keys = new Set<string>();
    if (buildMatch) {
      for (const c of buildMatch.placeOptions) keys.add(cellKey(c));
    }
    if (placeAlt?.kind === "statue" && town) {
      town.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (
            cell.kind === "BUILDING" &&
            cell.cardId === "COTTAGE" &&
            !cell.statueResource
          ) {
            keys.add(cellKey({ row: r, col: c }));
          }
        }),
      );
    }
    if (
      (placeAlt?.kind === "factory" ||
        (placeAlt?.kind === "warehouse" && placeAlt.needsEject) ||
        mustPlace) &&
      town
    ) {
      town.forEach((row, r) =>
        row.forEach((cell, c) => {
          if (cell.kind === "EMPTY") keys.add(cellKey({ row: r, col: c }));
        }),
      );
    }
    return keys;
  }, [buildMatch, placeAlt, town, mustPlace]);

  const phaseHint = useMemo(() => {
    if (!view) return t("tt.connecting");
    if (view.pendingPrompt) {
      return t("tt.resolvePrompt");
    }
    if (view.phase === "SETUP") {
      return view.you?.monumentOffer
        ? t("tt.chooseMonument")
        : t("tt.waitingMonuments");
    }
    if (view.phase === "NAME") {
      if (view.mode === "TOWN_HALL") {
        return youAreMayor ? t("tt.youMayor") : t("tt.waitingMayor");
      }
      if (view.mode === "SOLO") {
        return t("tt.soloChoose");
      }
      return youAreMB ? t("tt.youMB") : t("tt.waitingMB");
    }
    if (view.phase === "PLACE") {
      if (view.you?.placedThisRound) return t("tt.waitingPlace");
      if (isFreeChoice) {
        return freeChoiceResource
          ? t("tt.placeResource", {
              resource: resourceLabel(freeChoiceResource),
            })
          : t("tt.freeChoicePick");
      }
      return t("tt.placeNamed", {
        resource: view.namedResource
          ? resourceLabel(view.namedResource)
          : t("tt.aResource"),
      });
    }
    if (view.phase === "BUILD") {
      if (view.you?.buildClosed) return t("tt.waitingBuild");
      if (buildCardId && !buildMatch) {
        return t("tt.clickPattern");
      }
      if (buildMatch) {
        return t("tt.clickPlace");
      }
      return t("tt.selectOrEnd");
    }
    if (view.phase === "END") return t("tt.gameOver");
    return view.phase;
  }, [
    view,
    youAreMB,
    youAreMayor,
    isFreeChoice,
    freeChoiceResource,
    buildCardId,
    buildMatch,
    resourceLabel,
    t,
  ]);

  function playerTitle(id: string, seat: number, isYou = false) {
    const label = labelById.get(id);
    const name = label?.displayName ?? t("tt.seat", { n: seat });
    const emoji = label?.avatarEmoji ?? "🎲";
    const isMB = view?.masterBuilderPlayerId === id;
    return (
      <span className="tt-player-title">
        <span aria-hidden>{emoji}</span>
        <span>
          {name}
          {isYou ? t("tt.youSuffix") : ""}
        </span>
        {isMB && (
          <HammerIcon size={18} title={t("tt.masterBuilder")} />
        )}
      </span>
    );
  }

  function onCellClick(row: number, col: number) {
    setSelected({ row, col });

    if (view?.phase === "PLACE") {
      if (view.you?.placedThisRound) return;
      const cell = view.you?.town?.[row]?.[col];
      if (!cell) return;

      if (placeAlt?.kind === "statue") {
        if (cell.kind !== "BUILDING" || cell.cardId !== "COTTAGE") return;
        if (cell.statueResource) return;
        sendCommand("tt/place-statue", { cell: { row, col } });
        setPlaceAlt(null);
        return;
      }

      if (cell.kind !== "EMPTY") return;

      if (placeAlt?.kind === "factory") {
        sendCommand("tt/place-factory", {
          cell: { row, col },
          resource: placeAlt.resource,
          factoryBuildingId: placeAlt.buildingId,
        });
        setPlaceAlt(null);
        return;
      }

      if (placeAlt?.kind === "warehouse" && placeAlt.needsEject) {
        sendCommand("tt/place-warehouse", {
          warehouseBuildingId: placeAlt.buildingId,
          ejectTo: { row, col },
        });
        setPlaceAlt(null);
        return;
      }

      if (isFreeChoice) {
        if (!freeChoiceResource) return;
        if (bankBanned.has(freeChoiceResource)) return;
        sendCommand("tt/place", {
          cell: { row, col },
          resource: freeChoiceResource,
        });
        setFreeChoiceResource(null);
        return;
      }
      sendCommand("tt/place", { cell: { row, col } });
      return;
    }

    if (!canBuild || !buildCardId || !selectedCardOption) return;

    if (!buildMatch) {
      const containing = selectedCardOption.matches.filter((m) =>
        m.patternCells.some((c) => c.row === row && c.col === col),
      );
      if (containing.length === 0) return;
      setBuildMatch(containing[0]!);
      return;
    }

    const canPlace = buildMatch.placeOptions.some(
      (c) => c.row === row && c.col === col,
    );
    if (!canPlace) return;

    sendCommand("tt/build", {
      cardId: buildCardId,
      patternCells: buildMatch.patternCells,
      placeAt: { row, col },
    });
    setBuildCardId(null);
    setBuildMatch(null);
  }

  function selectBuildCard(cardId: string) {
    if (!canBuild) return;
    const opt = view?.buildOptions.find((o) => o.cardId === cardId);
    if (!opt || opt.matches.length === 0) return;
    if (buildCardId === cardId) {
      setBuildCardId(null);
      setBuildMatch(null);
      return;
    }
    setBuildCardId(cardId);
    setBuildMatch(opt.matches.length === 1 ? opt.matches[0]! : null);
  }

  /** Start a build: select card + pattern, then player picks a place square. */
  function startBuild(opt: BuildCardOption) {
    if (!canBuild) return;
    if (opt.matches.length === 0) return;
    setBuildCardId(opt.cardId);
    // One match → highlight its place options; several → wait for cube click.
    setBuildMatch(opt.matches.length === 1 ? opt.matches[0]! : null);
  }

  const prompt = view?.pendingPrompt;
  const patternReady = view?.patternReady ?? [];

  function resourceButton(
    r: Resource,
    opts: {
      key?: string;
      disabled?: boolean;
      active?: boolean;
      secondary?: boolean;
      onClick: () => void;
    },
  ) {
    return (
      <button
        key={opts.key ?? r}
        type="button"
        className={`btn tt-resource-btn${opts.secondary ? " secondary" : ""}${opts.active ? " is-active" : ""}`}
        disabled={opts.disabled}
        onClick={opts.onClick}
      >
        <ResourceIcon resource={r} size={26} />
        {resourceLabel(r)}
      </button>
    );
  }

  const dockHasContent =
    (view?.phase === "NAME" &&
      ((view.mode === "STANDARD" && youAreMB) ||
        (view.mode === "TOWN_HALL" && youAreMayor) ||
        view.mode === "SOLO")) ||
    (view?.phase === "PLACE" &&
      isFreeChoice &&
      Boolean(view.you) &&
      !view.you?.placedThisRound) ||
    mustPlace ||
    placeWaiting ||
    Boolean(placeAlt) ||
    Boolean(prompt) ||
    (canBuild && (view?.buildOptions?.length ?? 0) > 0) ||
    (view?.phase === "BUILD" &&
      Boolean(view.you) &&
      !view.you?.buildClosed &&
      !prompt);

  return (
    <section
      className={["stack tt-board", dockHasContent ? "has-dock" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <header className="tt-hero">
        <h1 className="tt-title-full">{t("tt.title")}</h1>
        <p className="tt-title-compact" aria-hidden>
          {t("tt.title")}
        </p>
        <div className="tt-meta">
          <span className="tt-chip">
            {t("tt.room")} <strong>{joinCode}</strong>
          </span>
          <span className="tt-chip">
            {t("tt.mode")} <strong>{view?.mode ?? "—"}</strong>
          </span>
          {view?.masterBuilderPlayerId && view.mode === "STANDARD" && (
            <span className="tt-chip tt-chip-mb">
              <HammerIcon size={16} title={t("tt.masterBuilder")} />
              <strong>
                {labelById.get(view.masterBuilderPlayerId)?.displayName ??
                  t("tt.masterBuilder")}
              </strong>
            </span>
          )}
          <span className="tt-chip">
            {t("tt.round")} <strong>{view?.round ?? "—"}</strong>
          </span>
          <span className="tt-chip">
            {t("tt.phase")} <strong>{view?.phase ?? "—"}</strong>
          </span>
          <span className="tt-chip">
            {t("tt.socket")} <strong>{status}</strong>
          </span>
          {view?.namedResource && (
            <span
              className={
                mustPlace || placeWaiting
                  ? "tt-chip tt-chip-named-active"
                  : "tt-chip"
              }
            >
              {t("tt.named")}{" "}
              <ResourceIcon
                resource={view.namedResource}
                size={mustPlace || placeWaiting ? 22 : 16}
              />{" "}
              <strong>{resourceLabel(view.namedResource)}</strong>
            </span>
          )}
          {isFreeChoice && (
            <span
              className={
                mustPlace || placeWaiting
                  ? "tt-chip tt-chip-named-active"
                  : "tt-chip"
              }
            >
              <strong>{t("tt.freeChoice")}</strong>
              {freeChoiceResource && (
                <>
                  {" "}
                  <ResourceIcon resource={freeChoiceResource} size={22} />{" "}
                  <strong>{resourceLabel(freeChoiceResource)}</strong>
                </>
              )}
            </span>
          )}
        </div>
        {!mustPlace && !placeWaiting && (
          <p className="tt-hint">{phaseHint}</p>
        )}
      </header>

      {view?.phase === "SETUP" && view.you?.monumentOffer && (
        <div className="tt-panel stack">
          <h2 className="card-title">{t("tt.keepMonument")}</h2>
          <p className="muted">{t("tt.keepMonumentHint")}</p>
          <div className="tt-cards">
            {view.you.monumentOffer.map((id) => {
              const card = view.cards.find((c) => c.id === id);
              return card ? (
                <PatternDiagram
                  key={id}
                  card={card}
                  selectable
                  onSelect={() =>
                    sendCommand("tt/choose-monument", { cardId: id })
                  }
                />
              ) : (
                <button
                  key={id}
                  type="button"
                  className="btn"
                  onClick={() =>
                    sendCommand("tt/choose-monument", { cardId: id })
                  }
                >
                  {id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Board-first play surface */}
      <div
        className={[
          "stack tt-town-panel is-you tt-play-zone",
          mustPlace ? "is-place-turn" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <h2 className="card-title">
          {view?.you
            ? playerTitle(view.you.id, view.you.seat, true)
            : t("tt.yourTown")}
        </h2>
        {view?.you && (
          <p className="muted tt-you-status">
            {view.you.placedThisRound ? t("tt.placed") : t("tt.notPlaced")} ·{" "}
            {view.you.buildClosed ? t("tt.buildDone") : t("tt.buildingOpen")}
            {view.you.completed ? t("tt.completed") : ""}
            {view.you.cavern?.length
              ? t("tt.cavern", { n: view.you.cavern.length })
              : ""}
            {view.you.monumentCardId && !view.you.monumentBuilt
              ? t("tt.monumentReady")
              : ""}
          </p>
        )}
        <div className="tt-grid-wrap">
          {!town ? (
            <p className="muted">{t("tt.waitingView")}</p>
          ) : (
            <TownGrid
              town={town}
              size="lg"
              cellScores={
                view?.you
                  ? view.scores?.entries.find((e) => e.playerId === view.you!.id)
                      ?.cellScores
                  : undefined
              }
              interactive={
                (view?.phase === "PLACE" &&
                  !view.you?.placedThisRound &&
                  (placeAlt?.kind === "statue" ||
                    placeAlt?.kind === "factory" ||
                    (placeAlt?.kind === "warehouse" && placeAlt.needsEject) ||
                    !isFreeChoice ||
                    Boolean(freeChoiceResource))) ||
                Boolean(canBuild && buildCardId)
              }
              selected={selected}
              highlightKeys={highlightKeys}
              placeKeys={placeKeys}
              onCellClick={onCellClick}
            />
          )}
        </div>
      </div>

      {/* Sticky turn dock: name / place / build CTAs */}
      <div className="tt-turn-dock">
        {view?.phase === "NAME" && view.mode === "STANDARD" && youAreMB && (
          <div className="tt-panel stack">
            <h2 className="card-title">
              <span className="tt-player-title">
                <HammerIcon size={20} title={t("tt.masterBuilder")} />
                {t("tt.nameResource")}
              </span>
            </h2>
            {bankBanned.size > 0 && (
              <p className="muted">
                {t("tt.bankBans", {
                  list: [...bankBanned].map((r) => resourceLabel(r)).join(", "),
                })}
              </p>
            )}
            <div className="tt-resource-row">
              {RESOURCES.map((r) =>
                resourceButton(r, {
                  disabled: bankBanned.has(r),
                  onClick: () =>
                    sendCommand("tt/name-resource", { resource: r }),
                }),
              )}
            </div>
          </div>
        )}

        {view?.phase === "NAME" && view.mode === "TOWN_HALL" && youAreMayor && (
          <div className="tt-panel stack">
            <h2 className="card-title">{t("tt.mayorReveal")}</h2>
            <p className="muted">
              {t("tt.deckDiscard", {
                draw: view.resourceDeck?.drawCount ?? "—",
                discard: view.resourceDeck?.discardCount ?? "—",
              })}
            </p>
            <div className="tt-actions">
              <button
                type="button"
                className="btn"
                onClick={() => sendCommand("tt/reveal-resource", {})}
              >
                {t("tt.revealNext")}
              </button>
            </div>
          </div>
        )}

        {view?.phase === "NAME" && view.mode === "SOLO" && (
          <div className="tt-panel stack">
            <h2 className="card-title">{t("tt.chooseFaceUp")}</h2>
            <div className="tt-resource-row">
              {(view.resourceDeck?.faceUp ?? []).map((r, idx) =>
                resourceButton(r, {
                  key: `${r}-${idx}`,
                  onClick: () =>
                    sendCommand("tt/choose-solo-resource", { cardIndex: idx }),
                }),
              )}
            </div>
          </div>
        )}

        {view?.phase === "PLACE" &&
          isFreeChoice &&
          view.you &&
          !view.you.placedThisRound && (
            <div className="tt-panel stack">
              <h2 className="card-title">{t("tt.freeChoiceResource")}</h2>
              {bankBanned.size > 0 && (
                <p className="muted">
                  {t("tt.bankBans", {
                    list: [...bankBanned]
                      .map((r) => resourceLabel(r))
                      .join(", "),
                  })}
                </p>
              )}
              <div className="tt-resource-row">
                {RESOURCES.map((r) =>
                  resourceButton(r, {
                    disabled: bankBanned.has(r),
                    secondary: freeChoiceResource !== r,
                    active: freeChoiceResource === r,
                    onClick: () => {
                      setPlaceAlt(null);
                      setFreeChoiceResource(r);
                    },
                  }),
                )}
              </div>
            </div>
          )}

        {mustPlace && placeResource && (
          <div className="tt-panel stack tt-place-now" role="status">
            <h2 className="card-title">
              <ResourceIcon
                resource={placeResource}
                size={isNarrow ? 36 : 48}
                className="tt-place-now-icon"
              />
              {t("tt.placeNowTitle", {
                resource: resourceLabel(placeResource),
              })}
            </h2>
            <p className="muted">{t("tt.placeNowHint")}</p>
          </div>
        )}

        {placeWaiting && (
          <div className="tt-panel stack tt-place-waiting" role="status">
            <h2 className="card-title">{t("tt.placeNowWaitingTitle")}</h2>
            <p className="muted">{t("tt.placeNowWaitingHint")}</p>
          </div>
        )}

        {view && (
          <PlaceAltPanel
            view={view}
            namedByOther={namedByOther}
            mode={placeAlt}
            onModeChange={(m) => {
              setFreeChoiceResource(null);
              setPlaceAlt(m);
            }}
            sendCommand={sendCommand}
          />
        )}

        {prompt && view?.you && (
          <PendingPromptPanel
            prompt={prompt}
            town={view.you.town}
            cards={view.cards}
            sendCommand={sendCommand}
          />
        )}

        {canBuild && (view?.buildOptions?.length ?? 0) > 0 && (
          <div className="tt-panel stack tt-build-ready">
            <h2 className="card-title">{t("tt.buildReadyTitle")}</h2>
            <p className="muted">
              {buildMatch
                ? t("tt.clickPlace")
                : buildCardId
                  ? t("tt.clickPattern")
                  : t("tt.buildReadyHint")}
            </p>
            <div className="tt-actions">
              {view!.buildOptions.map((opt) => (
                <button
                  key={opt.cardId}
                  type="button"
                  className={
                    buildCardId === opt.cardId ? "btn" : "btn secondary"
                  }
                  onClick={() => {
                    startBuild(opt);
                    if (isNarrow) setPatternsOpen(true);
                  }}
                >
                  {t("tt.buildCard", { name: labelCard(opt.cardId) })}
                  {opt.matches.length > 1 ? ` ×${opt.matches.length}` : ""}
                </button>
              ))}
            </div>
          </div>
        )}

        {view?.phase === "BUILD" &&
          view.you &&
          !view.you.buildClosed &&
          !prompt && (
            <div className="tt-actions tt-end-build-row">
              {buildCardId && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setBuildCardId(null);
                    setBuildMatch(null);
                  }}
                >
                  {t("tt.cancelBuild")}
                </button>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const remaining = view?.buildOptions?.length ?? 0;
                  if (remaining > 0) {
                    const ok = window.confirm(
                      t("tt.endBuildConfirm", { n: remaining }),
                    );
                    if (!ok) return;
                  }
                  const cubes =
                    town?.flat().filter((c) => c.kind === "RESOURCE").length ??
                    0;
                  if (cubes > 0) {
                    const ok = window.confirm(
                      t("tt.endBuildCubesConfirm", { n: cubes }),
                    );
                    if (!ok) return;
                  }
                  sendCommand("tt/end-build", {});
                }}
              >
                {t("tt.endBuild")}
              </button>
            </div>
          )}
      </div>

      {!canBuild &&
        patternReady.length > 0 &&
        view?.phase !== "END" &&
        view?.phase !== "SETUP" && (
          <p className="tt-hint tt-pattern-ready">
            {t("tt.patternReadyWaiting", {
              list: patternReady.map((p) => labelCard(p.cardId)).join(", "),
            })}
          </p>
        )}

      {(view?.opponents.length ?? 0) > 0 && (
        <section className="tt-opponents" aria-label={t("tt.opponents")}>
          <h2 className="tt-opponents-title">{t("tt.opponents")}</h2>
          <div className="tt-opponents-strip">
            {view!.opponents.map((o) => {
              const expanded = !isNarrow || expandedOppId === o.id;
              const scores = view!.scores?.entries.find(
                (e) => e.playerId === o.id,
              )?.cellScores;
              return (
                <div
                  key={o.id}
                  className={[
                    "stack tt-town-panel tt-opp-panel",
                    expanded ? "is-expanded" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <h2 className="card-title tt-opp-desktop-head">
                    {playerTitle(o.id, o.seat)}
                  </h2>
                  <p className="muted tt-opp-desktop-head">
                    {o.placedThisRound ? t("tt.placed") : t("tt.notPlaced")} ·{" "}
                    {o.buildClosed ? t("tt.buildDone") : t("tt.buildingOpen")}
                    {o.completed ? t("tt.completed") : ""}
                    {o.cavernCount ? t("tt.cavernOpp", { n: o.cavernCount }) : ""}
                  </p>
                  <button
                    type="button"
                    className="tt-opp-toggle"
                    aria-expanded={expanded}
                    onClick={() =>
                      setExpandedOppId((cur) => (cur === o.id ? null : o.id))
                    }
                  >
                    <span className="tt-opp-toggle-label">
                      {playerTitle(o.id, o.seat)}
                    </span>
                    <span className="muted tt-opp-toggle-meta">
                      {o.placedThisRound ? t("tt.placed") : t("tt.notPlaced")} ·{" "}
                      {o.buildClosed ? t("tt.buildDone") : t("tt.buildingOpen")}
                      {o.completed ? t("tt.completed") : ""}
                    </span>
                    <span className="tt-opp-toggle-hint">
                      {expanded ? t("tt.collapseTown") : t("tt.expandTown")}
                    </span>
                  </button>
                  <div className="tt-grid-wrap">
                    <TownGrid
                      town={o.town}
                      size={expanded ? "lg" : "sm"}
                      dimmed
                      cellScores={expanded ? scores : undefined}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(view?.phase === "END" || view?.scores) && view?.scores && (
        <div className="tt-panel stack">
          <h2 className="card-title">{t("tt.finalScores")}</h2>
          <p className="tt-score-note">{t("tt.scoreEmptyNote")}</p>
          <ul className="tt-scores">
            {view.scores.entries
              .slice()
              .sort((a, b) => b.total - a.total)
              .map((e) => {
                const label = labelById.get(e.playerId);
                const won = view.scores!.winners.includes(e.playerId);
                const lines = Object.entries(e.breakdown).sort((a, b) =>
                  a[0].localeCompare(b[0]),
                );
                return (
                  <li key={e.playerId}>
                    <div className="tt-score-head">
                      <span>
                        {label?.avatarEmoji ?? "·"}{" "}
                        {label?.displayName ?? e.playerId}
                        {won ? t("tt.winner") : ""}
                      </span>
                      <strong>{t("tt.vp", { n: e.total })}</strong>
                    </div>
                    {lines.length > 0 && (
                      <ul className="tt-score-breakdown">
                        {lines.map(([key, vp]) => {
                          const name =
                            key === "emptySquares"
                              ? t("tt.scoreEmptySquares")
                              : labelCard(key);
                          const signed = vp > 0 ? `+${vp}` : String(vp);
                          return (
                            <li key={key}>
                              <span>{name}</span>
                              <span className={vp < 0 ? "neg" : undefined}>
                                {t("tt.vpSigned", { n: signed })}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      <div
        className={[
          "tt-panel stack tt-patterns-panel",
          patternsOpen || !isNarrow ? "is-open" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="tt-patterns-head">
          <h2 className="card-title">{t("tt.patterns")}</h2>
          <button
            type="button"
            className="btn secondary tt-patterns-toggle"
            aria-expanded={patternsOpen || !isNarrow}
            onClick={() => setPatternsOpen((v) => !v)}
          >
            {patternsOpen ? t("tt.hidePatterns") : t("tt.showPatterns")}
          </button>
        </div>
        <div className="tt-patterns-body">
          <p className="muted">
            {t("tt.patternsHint")}
            {canBuild ? t("tt.patternsHintBuild") : ""}
          </p>
          <div className="tt-resource-row tt-resource-legend">
            {RESOURCES.map((r) => (
              <span key={r} className="tt-chip">
                <ResourceIcon resource={r} size={16} /> {resourceLabel(r)}
              </span>
            ))}
          </div>
          <div className="tt-cards">
            {(view?.cards ?? []).map((card) => {
              const matches = matchCountByCard.get(card.id) ?? 0;
              return (
                <PatternDiagram
                  key={card.id}
                  card={card}
                  selectable={canBuild && matches > 0}
                  selected={buildCardId === card.id}
                  matchCount={canBuild ? matches : 0}
                  onSelect={() => {
                    selectBuildCard(card.id);
                    if (isNarrow) setPatternsOpen(false);
                  }}
                />
              );
            })}
            {!view?.cards?.length && (
              <p className="muted">{t("tt.patternsEmpty")}</p>
            )}
          </div>
        </div>
      </div>

      {lastError && <p className="error">{lastError}</p>}

      {isHost && onEndParty && (
        <div className="tt-actions">
          <button type="button" className="btn secondary" onClick={onEndParty}>
            {t("tt.endParty")}
          </button>
        </div>
      )}
    </section>
  );
}
