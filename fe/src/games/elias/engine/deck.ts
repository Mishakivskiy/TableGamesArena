import { filterPackEntries } from "./filters";
import type {
  Deck,
  Deps,
  Effect,
  Game,
  Pack,
  RandomSource,
  RoundRules,
} from "./types";
import { EngineError } from "./types";

export function ensureDeck(
  game: Game,
  rules: RoundRules,
  deps: Deps,
): { game: Game; effects: Effect[] } {
  const existing = game.decks[rules.packId];
  if (existing && existing.order.length > 0) {
    return { game, effects: [] };
  }

  const pack = deps.packs[rules.packId];
  if (!pack) {
    return {
      game,
      effects: [{ kind: "needPack", packId: rules.packId }],
    };
  }

  const { ids, fellBack } = filterPackEntries(pack, rules, game.settings);
  if (ids.length === 0) {
    throw new EngineError("DECK_EMPTY", `No entries for ${rules.packId}`);
  }

  const order = deps.random.shuffle(ids);
  const decks = {
    ...game.decks,
    [rules.packId]: { packId: rules.packId, order, next: 0 },
  };
  const packVersions = {
    ...game.packVersions,
    [rules.packId]: pack.version,
  };

  const effects: Effect[] = [];
  if (fellBack) {
    effects.push({
      kind: "toast",
      message: "Difficulty eased for this round (too few words)",
    });
  }

  return {
    game: {
      ...game,
      decks,
      packVersions,
      rngCounter: deps.random.counter,
    },
    effects,
  };
}

/**
 * Align a restored game with currently loaded packs: refresh versions,
 * drop missing deck IDs, and clear a live card that no longer exists.
 */
export function reconcileGameWithPacks(
  game: Game,
  packs: Record<string, Pack>,
): Game {
  if (Object.keys(packs).length === 0) return game;

  const present = new Set<string>();
  const packVersions = { ...game.packVersions };
  for (const [id, pack] of Object.entries(packs)) {
    packVersions[id] = pack.version;
    for (const entry of pack.entries) present.add(entry.id);
  }

  const decks: Game["decks"] = {};
  for (const [packId, deck] of Object.entries(game.decks)) {
    const pack = packs[packId];
    if (!pack) {
      decks[packId] = deck;
      continue;
    }
    const inPack = new Set(pack.entries.map((e) => e.id));
    const order = deck.order.filter((id) => inPack.has(id));
    if (order.length === 0) {
      // Drop empty deck so ensureDeck rebuilds from the current pack.
      continue;
    }
    const next = deck.order
      .slice(0, deck.next)
      .filter((id) => inPack.has(id)).length;
    decks[packId] = {
      packId,
      order,
      next: Math.min(next, order.length),
    };
  }

  let { turn, phase } = game;
  if (turn?.card && !present.has(turn.card.entryId)) {
    turn = {
      ...turn,
      card: null,
      endsAt: undefined,
      pausedRemainingMs: undefined,
      countdownEndsAt: undefined,
    };
    if (
      phase === "WORD_ACTIVE" ||
      phase === "TURN_ACTIVE" ||
      phase === "WORD_HIDDEN" ||
      phase === "WORD_DONE" ||
      phase === "COUNTDOWN"
    ) {
      phase = "HAND_OFF";
    }
  }

  return {
    ...game,
    decks,
    packVersions,
    turn,
    phase,
  };
}

/**
 * Draw next unused card id. Adds to usedIds.
 * Exhausted: rebuild from pack minus usedIds; then reshuffle unscored return pool.
 */
export function drawCard(
  game: Game,
  packId: string,
  deps: Deps,
  opts?: { allowReuseUnscored?: string[] },
): { game: Game; entryId: string } {
  let g = game;
  let deck = g.decks[packId];
  if (!deck) {
    throw new EngineError("PACK_NOT_LOADED", packId);
  }

  const used = new Set(g.usedIds);
  const packEntryIds = deps.packs[packId]
    ? new Set(deps.packs[packId]!.entries.map((e) => e.id))
    : null;

  const tryDraw = (d: Deck): string | null => {
    while (d.next < d.order.length) {
      const id = d.order[d.next]!;
      d.next += 1;
      if (used.has(id)) continue;
      if (packEntryIds && !packEntryIds.has(id)) continue;
      return id;
    }
    return null;
  };

  // Work on a mutable copy of the deck pointer
  deck = { ...deck, order: deck.order.slice() };
  let entryId = tryDraw(deck);

  if (!entryId) {
    const pack = deps.packs[packId];
    if (!pack) throw new EngineError("PACK_NOT_LOADED", packId);
    const fresh = pack.entries.map((e) => e.id).filter((id) => !used.has(id));
    if (fresh.length > 0) {
      deck = {
        packId,
        order: deps.random.shuffle(fresh),
        next: 0,
      };
      entryId = tryDraw(deck);
    }
  }

  if (!entryId && opts?.allowReuseUnscored?.length) {
    deck = {
      packId,
      order: deps.random.shuffle(opts.allowReuseUnscored.slice()),
      next: 0,
    };
    used.clear(); // last resort: ignore used for these
    entryId = tryDraw(deck);
  }

  if (!entryId) {
    // Absolute last resort: reshuffle entire pack ignoring usedIds
    const pack = deps.packs[packId];
    if (!pack || pack.entries.length === 0) {
      throw new EngineError("DECK_EMPTY", packId);
    }
    deck = {
      packId,
      order: deps.random.shuffle(pack.entries.map((e) => e.id)),
      next: 0,
    };
    entryId = deck.order[deck.next++]!;
  }

  const usedIds = g.usedIds.includes(entryId)
    ? g.usedIds
    : [...g.usedIds, entryId];

  g = {
    ...g,
    decks: { ...g.decks, [packId]: deck },
    usedIds,
    rngCounter: deps.random.counter,
  };

  return { game: g, entryId };
}

/** Return an unscored card to the front of the deck and remove from usedIds. */
export function returnCardToFront(game: Game, packId: string, entryId: string): Game {
  const deck = game.decks[packId];
  if (!deck) return game;

  const order = deck.order.filter((id) => id !== entryId);
  order.unshift(entryId);
  // next points after returned card so it is drawn next
  const next = 0;

  return {
    ...game,
    decks: {
      ...game.decks,
      [packId]: { packId, order, next },
    },
    usedIds: game.usedIds.filter((id) => id !== entryId),
  };
}

export function getEntry(pack: Pack | undefined, entryId: string) {
  return pack?.entries.find((e) => e.id === entryId);
}

export function syncRandom(deps: Deps, game: Game): RandomSource {
  // Caller should pass random already aligned; this updates game counter from deps.
  void game;
  return deps.random;
}
