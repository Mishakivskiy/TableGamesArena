import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import { getCard, SHRINE_SCORES } from '../../catalog/index.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import { allCells } from '../grid.js';
import { findMatches } from '../patterns.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import {
  cloneState,
  fail,
  monumentCardAllowed,
  ok,
  requireActivePlayer,
} from './helpers.js';
import {
  drainOpaleyeQueue,
  enqueueOpaleyeTriggers,
} from './opaleye.js';
import { maybeEndBuildPhase } from './phases.js';

type BuildCmd = Extract<TinyTownsCommand, { type: 'tt/build' }>;
type EndBuildCmd = Extract<TinyTownsCommand, { type: 'tt/end-build' }>;

export function validateBuild(
  state: TinyTownsState,
  cmd: BuildCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'BUILD') return fail('WRONG_PHASE', 'Not in BUILD phase');
  if (state.pendingPrompt?.playerId === meta.playerId) {
    return fail('PROMPT_PENDING', 'Resolve the pending monument/building prompt first');
  }
  const player = requireActivePlayer(state, meta.playerId);
  if (!('id' in player)) return player;
  if (player.buildClosed) return fail('BUILD_CLOSED', 'Build window already closed');

  const cardId = cmd.payload.cardId;
  if (!monumentCardAllowed(state, player, cardId)) {
    return fail('CARD_NOT_AVAILABLE', `Cannot build ${cardId}`);
  }
  const card = getCard(cardId);
  if (!card) return fail('UNKNOWN_CARD', `Unknown card ${cardId}`);

  const matches = findMatches(player.town, card.pattern);
  const key = (cells: { row: number; col: number }[]) =>
    cells
      .map((c) => `${c.row},${c.col}`)
      .sort()
      .join('|');
  const wanted = key(cmd.payload.patternCells);
  const match = matches.find((m) => key(m.cells) === wanted);
  if (!match) {
    return fail('PATTERN_MISMATCH', 'Selected cells do not match the card pattern');
  }

  const { row, col } = cmd.payload.placeAt;
  if (card.placementRule === 'ANY_EMPTY_SQUARE') {
    // Shed: any empty square (including ones freed by this build — after remove)
    // Validate against current board OR pattern cells (will become empty).
    const isPatternCell = match.cells.some((c) => c.row === row && c.col === col);
    const cell = player.town[row]?.[col];
    const emptyNow = cell?.kind === 'EMPTY';
    if (!emptyNow && !isPatternCell) {
      return fail('BAD_PLACEMENT', 'Shed must go on an empty square');
    }
  } else {
    const onPattern = match.cells.some((c) => c.row === row && c.col === col);
    if (!onPattern) {
      return fail('BAD_PLACEMENT', 'Building must be placed on a pattern square');
    }
    // Trading Post squares stay occupied — cannot place building there
    const target = match.cells.find((c) => c.row === row && c.col === col);
    if (target?.resource === 'WILD') {
      return fail('BAD_PLACEMENT', 'Cannot place on a Trading Post square');
    }
  }

  return ok();
}

export function applyBuild(
  state: TinyTownsState,
  cmd: BuildCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const card = getCard(cmd.payload.cardId)!;
  const matches = findMatches(player.town, card.pattern);
  const key = (cells: { row: number; col: number }[]) =>
    cells
      .map((c) => `${c.row},${c.col}`)
      .sort()
      .join('|');
  const match = matches.find((m) => key(m.cells) === key(cmd.payload.patternCells))!;

  // Remove real resource cubes (Trading Posts stay)
  for (const cell of match.cells) {
    if (cell.resource === 'WILD') continue;
    player.town[cell.row][cell.col] = { kind: 'EMPTY' };
  }

  const { row, col } = cmd.payload.placeAt;
  const buildingId = `bld_${next.nextBuildingId++}`;
  const builtOrder = next.nextBuiltOrder++;

  let scoreSnapshot: number | undefined;
  if (card.id === 'SHRINE_OF_THE_ELDER_TREE') {
    let buildingCount = 1; // including itself
    for (const [r, c] of allCells()) {
      if (player.town[r][c].kind === 'BUILDING') buildingCount += 1;
    }
    scoreSnapshot =
      buildingCount >= 7
        ? SHRINE_SCORES[6]!
        : SHRINE_SCORES[Math.min(buildingCount, 6)]!;
  }

  player.town[row][col] = {
    kind: 'BUILDING',
    buildingId,
    cardId: card.id,
    builtOrder,
    ...(scoreSnapshot !== undefined ? { scoreSnapshot } : {}),
  };
  player.builtThisRound = true;

  const events: TinyTownsEvent[] = [
    {
      type: 'BUILT',
      playerId: meta.playerId,
      cardId: card.id,
      row,
      col,
    },
  ];

  if (card.category === 'MONUMENT') {
    player.monumentBuilt = true;
    if (card.id === 'FORT_IRONWEED') {
      player.cannotBeMasterBuilder = true;
    }
  }

  // Immediate prompts
  if (card.id === 'FACTORY' || card.id === 'BANK') {
    next.pendingPrompt = {
      kind: card.id === 'FACTORY' ? 'FACTORY_RESOURCE' : 'BANK_RESOURCE',
      playerId: meta.playerId,
      buildingId,
    };
  } else if (card.id === 'ARCHITECTS_GUILD') {
    next.pendingPrompt = { kind: 'ARCHITECT_REPLACE', playerId: meta.playerId };
  } else if (card.id === 'GROVE_UNIVERSITY') {
    next.pendingPrompt = { kind: 'GROVE_PLACE', playerId: meta.playerId };
  } else if (card.id === 'OPALEYES_WATCH') {
    next.pendingPrompt = { kind: 'OPALEYE_PICK', playerId: meta.playerId };
  }

  enqueueOpaleyeTriggers(next, meta.playerId, card.id);
  drainOpaleyeQueue(next, events);

  return { state: next, events };
}

export function validateEndBuild(
  state: TinyTownsState,
  _cmd: EndBuildCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'BUILD') return fail('WRONG_PHASE', 'Not in BUILD phase');
  if (state.pendingPrompt?.playerId === meta.playerId) {
    return fail('PROMPT_PENDING', 'Resolve pending prompt before ending build');
  }
  const player = requireActivePlayer(state, meta.playerId);
  if (!('id' in player)) return player;
  if (player.buildClosed) return fail('BUILD_CLOSED', 'Already ended build');
  return ok();
}

export function applyEndBuild(
  state: TinyTownsState,
  _cmd: EndBuildCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  player.buildClosed = true;
  const events: TinyTownsEvent[] = [];
  maybeEndBuildPhase(next, events);
  return { state: next, events };
}
