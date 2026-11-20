import type { Resource } from '../schemas/resources.js';
import { createSeededRandom } from './random.js';
import type { ResourceDeckState, TinyTownsState } from './state.js';

/** Draw top resource; reshuffle discard (drop top 5) when empty. */
export function drawResourceCard(
  state: TinyTownsState,
  deck: ResourceDeckState,
): Resource {
  if (deck.draw.length === 0) {
    reshuffleDiscard(state, deck);
  }
  const card = deck.draw.shift();
  if (!card) {
    throw new Error('Resource deck exhausted after reshuffle');
  }
  return card;
}

function reshuffleDiscard(state: TinyTownsState, deck: ResourceDeckState): void {
  const random = createSeededRandom(
    `${state.seed}:reshuffle:${state.round}:${deck.discard.length}`,
  );
  const shuffled = random.shuffle(deck.discard);
  deck.discard = shuffled.slice(0, 5);
  deck.draw = shuffled.slice(5);
}

/** Discard the currently named mayor card when leaving a drawn Town Hall round. */
export function discardNamedResource(state: TinyTownsState): void {
  if (
    state.mode !== 'TOWN_HALL' ||
    !state.namedResource ||
    !state.resourceDeck ||
    state.resourceSource?.kind !== 'MAYOR_DECK'
  ) {
    return;
  }
  state.resourceDeck.discard.push(state.namedResource);
}
