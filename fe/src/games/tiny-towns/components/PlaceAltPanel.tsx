"use client";

import { useT } from "@/shared/i18n";
import {
  RESOURCES,
  type Resource,
  type TinyTownsView,
} from "../types";
import {
  listCottageTargets,
  listFactoriesHolding,
  listWarehouses,
} from "../placeAlts";

export type PlaceAltMode =
  | { kind: "factory"; buildingId: string; resource: Resource }
  | { kind: "warehouse"; buildingId: string; needsEject: boolean }
  | { kind: "statue" };

type PlaceAltPanelProps = {
  view: TinyTownsView;
  namedByOther: boolean;
  mode: PlaceAltMode | null;
  onModeChange: (mode: PlaceAltMode | null) => void;
  sendCommand: (type: string, payload: unknown) => void;
};

export function PlaceAltPanel({
  view,
  namedByOther,
  mode,
  onModeChange,
  sendCommand,
}: PlaceAltPanelProps) {
  const t = useT();
  const resourceLabel = (r: Resource) => t(`resources.${r}`);

  const you = view.you;
  if (!you || you.placedThisRound || view.phase !== "PLACE") return null;
  if (!namedByOther || !view.namedResource) return null;

  const named = view.namedResource;
  const factories = listFactoriesHolding(you.town, named);
  const warehouses = listWarehouses(you.town);
  const cottages = listCottageTargets(you.town).filter((c) => !c.hasStatue);
  const canStatue =
    you.monumentCardId === "STATUE_OF_THE_BONDMAKER" &&
    you.monumentBuilt &&
    cottages.length > 0;
  const canCavern = (you.cavern?.length ?? 0) < 2;

  if (
    !canCavern &&
    factories.length === 0 &&
    warehouses.length === 0 &&
    !canStatue
  ) {
    return null;
  }

  return (
    <div className="tt-panel stack">
      <h2 className="card-title">{t("tt.altTitle")}</h2>
      <p className="muted">{t("tt.altHint")}</p>
      <div className="row" style={{ flexWrap: "wrap" }}>
        {canCavern && (
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              onModeChange(null);
              sendCommand("tt/place-cavern", {});
            }}
          >
            {t("tt.cavernBtn", { n: you.cavern?.length ?? 0 })}
          </button>
        )}

        {factories.map((f) =>
          RESOURCES.filter((r) => r !== named).map((r) => (
            <button
              key={`${f.buildingId}-${r}`}
              type="button"
              className={
                mode?.kind === "factory" &&
                mode.buildingId === f.buildingId &&
                mode.resource === r
                  ? "btn"
                  : "btn secondary"
              }
              onClick={() =>
                onModeChange({
                  kind: "factory",
                  buildingId: f.buildingId,
                  resource: r,
                })
              }
            >
              {t("tt.factoryTo", { resource: resourceLabel(r) })}
            </button>
          )),
        )}

        {warehouses.map((w) => {
          const mustEject = w.stored.length >= 3;
          const active =
            mode?.kind === "warehouse" && mode.buildingId === w.buildingId;
          return (
            <span key={w.buildingId} className="row">
              {!mustEject && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    onModeChange(null);
                    sendCommand("tt/place-warehouse", {
                      warehouseBuildingId: w.buildingId,
                    });
                  }}
                >
                  {t("tt.warehouseStore", { n: w.stored.length })}
                </button>
              )}
              {(mustEject || w.stored.length > 0) && (
                <button
                  type="button"
                  className={active && mode.needsEject ? "btn" : "btn secondary"}
                  onClick={() =>
                    onModeChange({
                      kind: "warehouse",
                      buildingId: w.buildingId,
                      needsEject: true,
                    })
                  }
                >
                  {t("tt.warehouseEject", { n: w.stored.length })}
                </button>
              )}
            </span>
          );
        })}

        {canStatue && (
          <button
            type="button"
            className={mode?.kind === "statue" ? "btn" : "btn secondary"}
            onClick={() => onModeChange({ kind: "statue" })}
          >
            {t("tt.statueCottage")}
          </button>
        )}
      </div>

      {mode?.kind === "factory" && (
        <p className="muted">
          {t("tt.factoryHint", { resource: resourceLabel(mode.resource) })}
        </p>
      )}
      {mode?.kind === "warehouse" && mode.needsEject && (
        <p className="muted">{t("tt.warehouseHint")}</p>
      )}
      {mode?.kind === "statue" && (
        <p className="muted">
          {t("tt.statueHint", { resource: resourceLabel(named) })}
        </p>
      )}

      {mode && (
        <button
          type="button"
          className="btn secondary"
          onClick={() => onModeChange(null)}
        >
          {t("tt.cancelAlt")}
        </button>
      )}
    </div>
  );
}
