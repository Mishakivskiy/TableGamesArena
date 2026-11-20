import {
  ALMSHOUSE_SCORES,
  getCard,
  STARLOOM_SCORES,
  TAVERN_SCORES,
} from '../../catalog/index.js';
import {
  allCells,
  CENTER,
  CORNERS,
  countEmpty,
  orthogonalNeighbors,
} from '../grid.js';
import type { PlayerState, TinyTownsState } from '../state.js';
import { assignFeeding } from './feeding.js';

export type PlayerScore = {
  playerId: string;
  total: number;
  breakdown: Record<string, number>;
  /** 4×4 VP contributed by each cell; sum equals `total`. */
  cellScores: number[][];
  emptySquares: number;
  cottagesForTie: number;
  masterBuilderTurns: number;
};

function emptyCellScores(): number[][] {
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 0));
}

/**
 * Score one player's town at game end.
 * Leftover RESOURCE cubes are treated as empty (−1 VP each), matching the
 * rulebook: remove cubes, then empty squares (no building) cost −1.
 * Warehouse-stored cubes stay on the Warehouse building and score via WAREHOUSE.
 */
export function scorePlayer(
  state: TinyTownsState,
  player: PlayerState,
): PlayerScore {
  const town = player.town;
  const fedIds = assignFeeding(town);
  const breakdown: Record<string, number> = {};
  const cellScores = emptyCellScores();
  let total = 0;

  const buildings = allCells()
    .map(([r, c]) => {
      const cell = town[r][c];
      if (cell.kind !== 'BUILDING') return null;
      return { row: r, col: c, ...cell };
    })
    .filter((b): b is NonNullable<typeof b> => b !== null);

  const hasCathedral = buildings.some((b) => b.cardId === 'CATHEDRAL_OF_CATERINA');

  // Empty = no building (RESOURCE cubes count as empty after conceptual removal).
  let emptySquares = 0;
  for (const [r, c] of allCells()) {
    if (town[r][c].kind !== 'BUILDING') {
      emptySquares += 1;
      const pen = hasCathedral ? 0 : -1;
      cellScores[r]![c] = pen;
    }
  }
  const emptyPenalty = hasCathedral ? 0 : -emptySquares;
  if (emptyPenalty !== 0) {
    breakdown.emptySquares = emptyPenalty;
    total += emptyPenalty;
  }

  const fedCottageEquiv = () => {
    let n = 0;
    for (const b of buildings) {
      if (!fedIds.has(b.buildingId)) continue;
      if (b.cardId === 'COTTAGE') n += 1;
      if (b.cardId === 'BARRETT_CASTLE') n += 2;
    }
    return n;
  };

  const cottageCountForTie = () => {
    let n = 0;
    for (const b of buildings) {
      if (b.cardId === 'COTTAGE') n += 1;
      if (b.cardId === 'BARRETT_CASTLE') n += 2;
    }
    return n;
  };

  const adjacentBuildings = (row: number, col: number) =>
    orthogonalNeighbors(row, col)
      .map(([r, c]) => town[r][c])
      .filter((cell) => cell.kind === 'BUILDING');

  // Group scores — attribute full table VP to earliest builtOrder cell so
  // sum(cellScores) === total (other instances show 0).
  const assignGroupScore = (cardId: 'TAVERN' | 'ALMSHOUSE', table: readonly number[]) => {
    const group = buildings
      .filter((b) => b.cardId === cardId)
      .slice()
      .sort((a, b) => a.builtOrder - b.builtOrder);
    if (group.length === 0) return;
    const vp = table[Math.min(group.length, table.length - 1)]!;
    breakdown[cardId] = vp;
    total += vp;
    const first = group[0]!;
    cellScores[first.row]![first.col] = vp;
    for (const rest of group.slice(1)) {
      cellScores[rest.row]![rest.col] = 0;
    }
  };
  assignGroupScore('TAVERN', TAVERN_SCORES);
  assignGroupScore('ALMSHOUSE', ALMSHOUSE_SCORES);

  for (const b of buildings) {
    const card = getCard(b.cardId);
    if (!card) continue;
    // Group buildings already scored above.
    if (card.scoringKind === 'TAVERN' || card.scoringKind === 'ALMSHOUSE') continue;
    let vp = 0;

    switch (card.scoringKind) {
      case 'COTTAGE':
        vp = fedIds.has(b.buildingId) ? 3 : 0;
        break;
      case 'FEEDER':
      case 'NONE':
        vp = 0;
        break;
      case 'WELL': {
        let n = 0;
        for (const cell of adjacentBuildings(b.row, b.col)) {
          if (cell.kind === 'BUILDING' && (cell.cardId === 'COTTAGE' || cell.cardId === 'BARRETT_CASTLE')) {
            // Barrett as 2 cottages for Well? Clarification: counts as 2 Cottages for scoring.
            n += cell.cardId === 'BARRETT_CASTLE' ? 2 : 1;
          }
        }
        vp = n;
        break;
      }
      case 'FOUNTAIN': {
        const hit = adjacentBuildings(b.row, b.col).some(
          (cell) => cell.kind === 'BUILDING' && getCard(cell.cardId)?.category === 'GREY',
        );
        vp = hit ? 2 : 0;
        break;
      }
      case 'MILLSTONE': {
        const hit = adjacentBuildings(b.row, b.col).some((cell) => {
          if (cell.kind !== 'BUILDING') return false;
          const cat = getCard(cell.cardId)?.category;
          return cat === 'RED' || cat === 'YELLOW';
        });
        vp = hit ? 2 : 0;
        break;
      }
      case 'SHED':
        vp = 1;
        break;
      case 'ABBEY': {
        const bad = adjacentBuildings(b.row, b.col).some((cell) => {
          if (cell.kind !== 'BUILDING') return false;
          const cat = getCard(cell.cardId)?.category;
          return cat === 'GREEN' || cat === 'YELLOW' || cat === 'BLACK';
        });
        vp = bad ? 0 : 3;
        break;
      }
      case 'CHAPEL':
        vp = fedCottageEquiv();
        break;
      case 'CLOISTER': {
        const cornerCloisters = buildings.filter(
          (x) =>
            x.cardId === 'CLOISTER' &&
            CORNERS.some(([r, c]) => r === x.row && c === x.col),
        ).length;
        vp = Math.min(4, cornerCloisters);
        break;
      }
      case 'TEMPLE': {
        let n = 0;
        for (const cell of adjacentBuildings(b.row, b.col)) {
          if (cell.kind !== 'BUILDING') continue;
          if (!fedIds.has(cell.buildingId)) continue;
          if (cell.cardId === 'COTTAGE') n += 1;
          if (cell.cardId === 'BARRETT_CASTLE') n += 2;
        }
        vp = n >= 2 ? 4 : 0;
        break;
      }
      case 'FEAST_HALL': {
        const mine = buildings.filter((x) => x.cardId === 'FEAST_HALL').length;
        if (state.mode === 'SOLO' || state.players.length === 1) {
          vp = 2;
        } else if (state.players.length === 2) {
          const other = state.players.find((p) => p.id !== player.id)!;
          const theirs = countCard(other.town, 'FEAST_HALL');
          if (mine > theirs) vp = 3;
          else vp = 2;
        } else {
          const right = rightNeighbor(state, player);
          const theirs = right ? countCard(right.town, 'FEAST_HALL') : 0;
          vp = 2 + (mine > theirs ? 1 : 0);
        }
        break;
      }
      case 'INN': {
        const conflict = buildings.some(
          (x) =>
            x.cardId === 'INN' &&
            x.buildingId !== b.buildingId &&
            (x.row === b.row || x.col === b.col),
        );
        vp = conflict ? 0 : 3;
        break;
      }
      case 'BAKERY': {
        const hit = adjacentBuildings(b.row, b.col).some((cell) => {
          if (cell.kind !== 'BUILDING') return false;
          const cat = getCard(cell.cardId)?.category;
          return cat === 'RED' || cat === 'BLACK';
        });
        vp = hit ? 3 : 0;
        break;
      }
      case 'MARKET': {
        const rowN = buildings.filter(
          (x) => x.cardId === 'MARKET' && x.row === b.row,
        ).length;
        const colN = buildings.filter(
          (x) => x.cardId === 'MARKET' && x.col === b.col,
        ).length;
        vp = Math.min(4, Math.max(rowN, colN));
        break;
      }
      case 'TAILOR': {
        const centered = buildings.filter(
          (x) =>
            x.cardId === 'TAILOR' &&
            CENTER.some(([r, c]) => r === x.row && c === x.col),
        ).length;
        vp = Math.min(5, 1 + centered);
        break;
      }
      case 'THEATER': {
        const types = new Set<string>();
        for (const x of buildings) {
          if (x.row !== b.row && x.col !== b.col) continue;
          if (x.cardId === 'THEATER') continue;
          if (x.cardId === 'BARRETT_CASTLE') types.add('COTTAGE');
          else types.add(x.cardId);
        }
        vp = Math.min(6, types.size);
        break;
      }
      case 'BANK':
        vp = 4;
        break;
      case 'TRADING_POST':
        vp = 1;
        break;
      case 'WAREHOUSE': {
        const stored = b.storedResources?.length ?? 0;
        vp = -stored;
        break;
      }
      case 'ARCHITECTS_GUILD':
        vp = 1;
        break;
      case 'ARCHIVE_OF_THE_SECOND_AGE': {
        const types = new Set(
          buildings
            .filter((x) => getCard(x.cardId)?.category !== 'MONUMENT')
            .map((x) => x.cardId),
        );
        vp = types.size;
        break;
      }
      case 'BARRETT_CASTLE':
        vp = fedIds.has(b.buildingId) ? 5 : 0;
        break;
      case 'CATHEDRAL_OF_CATERINA':
        vp = 2;
        break;
      case 'FORT_IRONWEED':
        vp = 7;
        break;
      case 'GROVE_UNIVERSITY':
        vp = 3;
        break;
      case 'MANDRAS_PALACE': {
        const types = new Set(
          adjacentBuildings(b.row, b.col)
            .filter((c) => c.kind === 'BUILDING')
            .map((c) => (c.kind === 'BUILDING' ? c.cardId : '')),
        );
        vp = 2 * types.size;
        break;
      }
      case 'SHRINE_OF_THE_ELDER_TREE': {
        vp = b.scoreSnapshot ?? 0;
        break;
      }
      case 'SILVA_FORUM': {
        vp = 1 + largestSameTypeGroup(town);
        break;
      }
      case 'THE_STARLOOM': {
        const rank = starloomRank(state, player.id);
        vp = STARLOOM_SCORES[Math.min(rank, STARLOOM_SCORES.length - 1)] ?? 0;
        break;
      }
      default:
        vp = 0;
    }

    cellScores[b.row]![b.col] = vp;
    if (vp !== 0) {
      breakdown[b.cardId] = (breakdown[b.cardId] ?? 0) + vp;
      total += vp;
    }
  }

  return {
    playerId: player.id,
    total,
    breakdown,
    cellScores,
    emptySquares: countEmptyAsEmptySquares(town),
    cottagesForTie: cottageCountForTie(),
    masterBuilderTurns:
      state.mode === 'TOWN_HALL' || state.mode === 'SOLO'
        ? 0
        : player.masterBuilderTurns,
  };
}

function countEmptyAsEmptySquares(town: PlayerState['town']): number {
  let n = 0;
  for (const [r, c] of allCells()) {
    if (town[r][c].kind !== 'BUILDING') n += 1;
  }
  return n;
}

function countCard(town: PlayerState['town'], cardId: string): number {
  let n = 0;
  for (const [r, c] of allCells()) {
    const cell = town[r][c];
    if (cell.kind === 'BUILDING' && cell.cardId === cardId) n += 1;
  }
  return n;
}

function rightNeighbor(
  state: TinyTownsState,
  player: PlayerState,
): PlayerState | undefined {
  const ordered = state.players.slice().sort((a, b) => a.seat - b.seat);
  const idx = ordered.findIndex((p) => p.id === player.id);
  if (idx < 0) return undefined;
  // "player on your right" = previous in hammer order (seat - 1)
  const right = ordered[(idx - 1 + ordered.length) % ordered.length];
  return right?.id === player.id ? undefined : right;
}

function largestSameTypeGroup(town: PlayerState['town']): number {
  const buildings = allCells()
    .map(([r, c]) => {
      const cell = town[r][c];
      return cell.kind === 'BUILDING' ? { r, c, cardId: cell.cardId } : null;
    })
    .filter((b): b is NonNullable<typeof b> => b !== null);

  let best = 0;
  const seen = new Set<string>();
  for (const start of buildings) {
    const sk = `${start.r},${start.c}`;
    if (seen.has(sk)) continue;
    const stack = [start];
    seen.add(sk);
    let size = 0;
    while (stack.length) {
      const cur = stack.pop()!;
      size += 1;
      for (const [r, c] of orthogonalNeighbors(cur.r, cur.c)) {
        const n = buildings.find((b) => b.r === r && b.c === c);
        if (n && n.cardId === start.cardId && !seen.has(`${r},${c}`)) {
          seen.add(`${r},${c}`);
          stack.push(n);
        }
      }
    }
    best = Math.max(best, size);
  }
  return best;
}

/** Olympic ranking: 0 = 1st place index into STARLOOM_SCORES. */
function starloomRank(state: TinyTownsState, playerId: string): number {
  let rank = 0;
  for (const group of state.completionOrder) {
    if (group.includes(playerId)) return rank;
    rank += group.length;
  }
  return Math.max(0, STARLOOM_SCORES.length - 1);
}
