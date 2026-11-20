"use client";

import { BuildingIcon } from "../icons/BuildingIcon";
import { ResourceIcon } from "../icons/ResourceIcon";
import type { CellRef, CellView } from "../types";
import { cellKey } from "../types";

type TownGridProps = {
  town: CellView[][];
  interactive?: boolean;
  selected?: CellRef | null;
  highlightKeys?: Set<string>;
  placeKeys?: Set<string>;
  onCellClick?: (row: number, col: number) => void;
  dimmed?: boolean;
  size?: "sm" | "md" | "lg";
  /** Per-cell VP after scoring; shown as +N / −N overlay. */
  cellScores?: number[][] | null;
};

function cellTitle(cell: CellView, r: number, c: number, vp?: number): string {
  const base =
    cell.kind === "EMPTY"
      ? `${r},${c} empty`
      : cell.kind === "RESOURCE"
        ? `${r},${c} ${cell.resource}`
        : (() => {
            const bits = [`${r},${c} ${cell.cardId}`];
            if (cell.storedResources?.length) {
              bits.push(`stored ${cell.storedResources.join(",")}`);
            }
            if (cell.statueResource) bits.push(`statue ${cell.statueResource}`);
            return bits.join(" · ");
          })();
  if (vp === undefined) return base;
  const signed = vp > 0 ? `+${vp}` : String(vp);
  return `${base} · ${signed} VP`;
}

function formatVp(vp: number): string {
  return vp > 0 ? `+${vp}` : String(vp);
}

function CellContent({ cell, iconSize }: { cell: CellView; iconSize: number }) {
  if (cell.kind === "EMPTY") {
    return <span className="tt-cell-slot" aria-hidden />;
  }
  if (cell.kind === "RESOURCE") {
    return <ResourceIcon resource={cell.resource} size={iconSize} />;
  }
  return (
    <span className="tt-building-wrap">
      <BuildingIcon cardId={cell.cardId} size={iconSize} />
      {Boolean(cell.storedResources?.length) && (
        <span className="tt-cell-badge">{cell.storedResources!.length}</span>
      )}
      {cell.statueResource && (
        <span className="tt-cell-statue">
          <ResourceIcon resource={cell.statueResource} size={16} />
        </span>
      )}
    </span>
  );
}

export function TownGrid({
  town,
  interactive = false,
  selected = null,
  highlightKeys,
  placeKeys,
  onCellClick,
  dimmed = false,
  size = "lg",
  cellScores = null,
}: TownGridProps) {
  const iconSize = size === "lg" ? 64 : size === "md" ? 52 : 22;
  const gridClass = [
    "tt-grid",
    size === "lg" ? "tt-grid-lg" : size === "md" ? "tt-grid-md" : "tt-grid-sm",
    dimmed ? "dimmed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={gridClass} role="grid" aria-readonly={!interactive}>
      {town.map((row, r) =>
        row.map((cell, c) => {
          const key = cellKey({ row: r, col: c });
          const active = selected?.row === r && selected?.col === c;
          const vp = cellScores?.[r]?.[c];
          const className = [
            "tt-cell",
            cell.kind === "EMPTY" ? "empty" : "",
            cell.kind === "RESOURCE" ? "resource" : "",
            cell.kind === "BUILDING" ? "building" : "",
            active ? "selected" : "",
            highlightKeys?.has(key) ? "pattern-hit" : "",
            placeKeys?.has(key) ? "place-target" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const content = <CellContent cell={cell} iconSize={iconSize} />;
          const title = cellTitle(cell, r, c, vp);

          // Always <div> (not <button>) so own/opponent icon box-model matches.
          return (
            <div
              key={key}
              className={className}
              title={title}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              onClick={
                interactive ? () => onCellClick?.(r, c) : undefined
              }
              onKeyDown={
                interactive
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onCellClick?.(r, c);
                      }
                    }
                  : undefined
              }
            >
              {content}
              {vp !== undefined && (
                <span
                  className={[
                    "tt-cell-vp",
                    vp > 0 ? "pos" : vp < 0 ? "neg" : "zero",
                  ].join(" ")}
                >
                  {formatVp(vp)}
                </span>
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
