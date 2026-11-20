import type { RandomSource, SetupContext } from '../../../game-runtime/contracts/plugin.js';
import {
  FIRST_GAME_SET,
  SOLO_BANNED_BUILDINGS,
  SOLO_BANNED_MONUMENTS,
  cardsByCategory,
  type BuildingCategory,
  type DealtBuildingCategory,
} from '../catalog/index.js';
import type { TinyTownsOptions } from '../schemas/options.js';
import type { Resource } from '../schemas/resources.js';
import { emptyTown } from './grid.js';
import type { PlayerState, ResourceDeckState, TinyTownsState } from './state.js';

const DEALT: DealtBuildingCategory[] = [
  'RED',
  'GREY',
  'ORANGE',
  'GREEN',
  'YELLOW',
  'BLACK',
];

const RESOURCES: Resource[] = ['WOOD', 'WHEAT', 'BRICK', 'GLASS', 'STONE'];

export function setupTinyTowns(
  ctx: SetupContext<TinyTownsOptions>,
): TinyTownsState {
  const options = ctx.options;
  const seed = options.seed ?? `${ctx.roomId}:${Date.now()}`;
  const random = ctx.random;

  const activeCards = dealActiveCards(options, random);
  const players = ctx.players
    .slice()
    .sort((a, b) => a.seat - b.seat)
    .map((p): PlayerState => ({
      id: p.id,
      seat: p.seat,
      town: emptyTown(),
      monumentBuilt: false,
      cavern: [],
      masterBuilderTurns: 0,
      completed: false,
      cannotBeMasterBuilder: false,
      buildClosed: false,
      placedThisRound: false,
      builtThisRound: false,
    }));

  if (options.monuments) {
    dealMonuments(players, options.mode, random);
  }

  const mode = options.mode;
  let resourceDeck: ResourceDeckState | undefined;
  let resourceSource: TinyTownsState['resourceSource'] = null;
  let masterBuilderPlayerId: string | null = null;
  let mayorPlayerId: string | null = null;
  const needsMonumentPick = players.some(
    (p) => p.monumentOffer && !p.monumentCardId,
  );
  let phase: TinyTownsState['phase'] = needsMonumentPick ? 'SETUP' : 'NAME';

  if (mode === 'STANDARD') {
    masterBuilderPlayerId = players[0]?.id ?? null;
    resourceSource = masterBuilderPlayerId
      ? { kind: 'MASTER_BUILDER', playerId: masterBuilderPlayerId }
      : null;
  } else if (mode === 'TOWN_HALL') {
    resourceDeck = buildResourceDeck(random);
    mayorPlayerId = players[0]?.id ?? null;
    resourceSource = { kind: 'MAYOR_DECK' };
  } else {
    resourceDeck = buildSoloDeck(random);
    resourceSource = { kind: 'SOLO_FACE_UP' };
  }

  return {
    roomId: ctx.roomId,
    mode,
    options,
    seed,
    round: 1,
    phase,
    resourceSource,
    namedResource: null,
    masterBuilderPlayerId,
    mayorPlayerId,
    activeCards,
    players,
    resourceDeck,
    completionOrder: [],
    nextBuildingId: 1,
    nextBuiltOrder: 1,
    pendingPrompt: null,
    opaleyeQueue: [],
  };
}

function dealActiveCards(
  options: TinyTownsOptions,
  random: RandomSource,
): TinyTownsState['activeCards'] {
  if (options.fixedBuildingSet) {
    return activeFromSet(options.fixedBuildingSet);
  }
  if (options.mode === 'SOLO') {
    // Still random per category, excluding banned.
    const active: TinyTownsState['activeCards'] = { COTTAGE: 'COTTAGE' };
    for (const cat of DEALT) {
      let pool = cardsByCategory[cat].map((c) => c.id);
      pool = pool.filter((id) => !SOLO_BANNED_BUILDINGS.includes(id));
      pool = random.shuffle(pool);
      active[cat] = pool[0]!;
    }
    return active;
  }
  // Seed only drives RNG (monuments / deck); building deal stays first-game
  // unless callers pass fixedBuildingSet or opt into randomDeal.
  if (options.randomDeal !== true) {
    return activeFromSet([...FIRST_GAME_SET]);
  }
  const active: TinyTownsState['activeCards'] = { COTTAGE: 'COTTAGE' };
  for (const cat of DEALT) {
    const pool = random.shuffle(cardsByCategory[cat].map((c) => c.id));
    active[cat] = pool[0]!;
  }
  return active;
}

function activeFromSet(ids: string[]): TinyTownsState['activeCards'] {
  const byCat: TinyTownsState['activeCards'] = { COTTAGE: 'COTTAGE' };
  for (const id of ids) {
    if (id === 'COTTAGE') continue;
    const card = cardsByCategory.RED.concat(
      cardsByCategory.GREY,
      cardsByCategory.ORANGE,
      cardsByCategory.GREEN,
      cardsByCategory.YELLOW,
      cardsByCategory.BLACK,
    ).find((c) => c.id === id);
    if (!card) throw new Error(`Unknown building in set: ${id}`);
    byCat[card.category as BuildingCategory] = id;
  }
  return byCat;
}

function dealMonuments(
  players: PlayerState[],
  mode: TinyTownsOptions['mode'],
  random: RandomSource,
): void {
  let pool = cardsByCategory.MONUMENT.map((c) => c.id);
  if (mode === 'SOLO') {
    pool = pool.filter((id) => !SOLO_BANNED_MONUMENTS.includes(id));
  }
  pool = random.shuffle(pool);
  for (const player of players) {
    const a = pool.pop();
    const b = pool.pop();
    if (a && b) {
      player.monumentOffer = [a, b];
    } else if (a) {
      player.monumentCardId = a;
    }
  }
}

function buildResourceDeck(random: RandomSource): ResourceDeckState {
  // H4: 3 of each = 15
  const cards: Resource[] = [];
  for (const r of RESOURCES) {
    cards.push(r, r, r);
  }
  const shuffled = random.shuffle(cards);
  const discard = shuffled.slice(0, 5);
  const draw = shuffled.slice(5);
  return { draw, discard, faceUp: [] };
}

function buildSoloDeck(random: RandomSource): ResourceDeckState {
  const cards: Resource[] = [];
  for (const r of RESOURCES) {
    cards.push(r, r, r);
  }
  const shuffled = random.shuffle(cards);
  return {
    draw: shuffled.slice(3),
    discard: [],
    faceUp: shuffled.slice(0, 3),
  };
}
