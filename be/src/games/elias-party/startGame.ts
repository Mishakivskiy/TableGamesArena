import { createLobbyGame } from '../elias/engine/createGame.js';
import { applyAndSyncCounter } from '../elias/engine/reducer.js';
import { createSeededRandom } from '../elias/engine/random.js';
import { defaultSettings } from '../elias/engine/rules.js';
import { selectExplainer } from '../elias/engine/selectors.js';
import type {
  Command,
  Deps,
  Game,
  Settings,
  TeamFormat,
} from '../elias/engine/types.js';
import { EngineError } from '../elias/engine/types.js';
import { getAllPacks, getPack } from '../elias/packs/bundle.js';
import {
  canStartPartyLobby,
  normalizePartyOptions,
  type PartyLobby,
  type PartySeat,
} from './lobby.js';
import { enabledRoundsFromCounts } from '../elias/engine/rules.js';

export type StrokePoint = [number, number];
export type Stroke = StrokePoint[];

export type PartyGameSession = {
  kind: 'playing';
  game: Game;
  strokes: Stroke[];
};

function formatForCounts(n: number): TeamFormat {
  if (n <= 1) return '1v1';
  if (n === 2) return '2v2';
  return '3v3';
}

export function settingsFromLobby(lobby: PartyLobby): Settings {
  if (!canStartPartyLobby(lobby)) throw new Error('LOBBY_NOT_READY');
  const team0All = lobby.seats.filter((s) => s.teamIndex === 0);
  const team1All = lobby.seats.filter((s) => s.teamIndex === 1);
  const n = Math.min(team0All.length, team1All.length, 3);
  if (n < 1) throw new Error('LOBBY_NOT_READY');

  const trim0 = team0All.slice(0, n);
  const trim1 = team1All.slice(0, n);
  const base = defaultSettings();
  const options = normalizePartyOptions(lobby.options);
  const enabledRounds = enabledRoundsFromCounts(options.roundCounts);

  return {
    ...base,
    format: formatForCounts(n),
    teamNames: options.teamNames,
    players: [trim0.map((s) => s.name), trim1.map((s) => s.name)],
    roundCounts: options.roundCounts,
    enabledRounds,
    drawingEnabled: enabledRounds.includes('DRAWING'),
    tabooForbiddenCount: options.tabooForbiddenCount,
    difficultyShift: options.difficultyShift,
    sound: false,
    vibration: false,
    language: 'uk',
  };
}

function equalTeams(lobby: PartyLobby): {
  t0: PartySeat[];
  t1: PartySeat[];
} {
  const team0All = lobby.seats.filter((s) => s.teamIndex === 0);
  const team1All = lobby.seats.filter((s) => s.teamIndex === 1);
  const n = Math.min(team0All.length, team1All.length, 3);
  return { t0: team0All.slice(0, n), t1: team1All.slice(0, n) };
}

function remapPlayersToDevices(
  game: Game,
  team0: PartySeat[],
  team1: PartySeat[],
): Game {
  const idMap = new Map<string, string>();
  team0.forEach((seat, i) => idMap.set(`t0-s${i}`, seat.deviceId));
  team1.forEach((seat, i) => idMap.set(`t1-s${i}`, seat.deviceId));
  const mapId = (id: string) => idMap.get(id) ?? id;

  return {
    ...game,
    players: game.players.map((p) => ({ ...p, id: mapId(p.id) })),
    teams: [
      { ...game.teams[0], playerIds: game.teams[0].playerIds.map(mapId) },
      { ...game.teams[1], playerIds: game.teams[1].playerIds.map(mapId) },
    ],
    turnOrder: game.turnOrder.map((slot) => ({
      ...slot,
      playerId: mapId(slot.playerId),
    })),
    turn: game.turn
      ? { ...game.turn, playerId: mapId(game.turn.playerId) }
      : null,
  };
}

export function makeDeps(now: number, seed: string, counter = 0): Deps {
  return {
    now,
    random: createSeededRandom(seed, counter),
    packs: getAllPacks(),
  };
}

export function advancePastHandOff(game: Game, deps: Deps): Game {
  let g = game;
  if (g.phase === 'ROUND_INTRO') {
    g = applyAndSyncCounter(g, { type: 'continue' }, deps).game;
  }
  if (g.phase === 'HAND_OFF') {
    g = applyAndSyncCounter(g, { type: 'handOffAck' }, deps).game;
  }
  return g;
}

export function startPartyGame(
  lobby: PartyLobby,
  now = Date.now(),
): PartyGameSession {
  const settings = settingsFromLobby(lobby);
  const { t0, t1 } = equalTeams(lobby);
  const seed = `party-${lobby.code}-${now}`;
  let game = createLobbyGame(settings, now);
  const deps = makeDeps(now, seed, 0);
  // Touch packs so missing ids fail early
  for (const round of game.rounds) getPack(round.packId);

  game = applyAndSyncCounter(
    game,
    { type: 'start', now, seed, gameId: `elias-${lobby.code}` },
    deps,
  ).game;
  game = remapPlayersToDevices(game, t0, t1);
  const deps2 = makeDeps(now, game.seed, game.rngCounter);
  game = advancePastHandOff(game, deps2);

  return { kind: 'playing', game, strokes: [] };
}

export function applyPartyCommand(
  session: PartyGameSession,
  cmd: Command,
): PartyGameSession {
  const deps = makeDeps(
    'now' in cmd && typeof cmd.now === 'number' ? cmd.now : Date.now(),
    session.game.seed,
    session.game.rngCounter,
  );
  let game = applyAndSyncCounter(session.game, cmd, deps).game;
  let strokes = session.strokes;

  if (
    cmd.type === 'guessed' ||
    cmd.type === 'skip' ||
    cmd.type === 'forbidden' ||
    cmd.type === 'notGuessed' ||
    cmd.type === 'confirmReview' ||
    cmd.type === 'continue' ||
    cmd.type === 'ready' ||
    cmd.type === 'nextWord' ||
    cmd.type === 'handOffAck'
  ) {
    strokes = [];
  }

  if (game.phase === 'HAND_OFF' || game.phase === 'ROUND_INTRO') {
    const d2 = makeDeps(deps.now, game.seed, game.rngCounter);
    game = advancePastHandOff(game, d2);
    strokes = [];
  }

  return { kind: 'playing', game, strokes };
}

export type PartyCardView = {
  entryId: string;
  text: string;
  forbiddenShown?: string[];
  part?: { first: boolean; last: boolean };
  personName?: string;
  firstUk?: string;
  lastUk?: string;
  glossUk?: string;
  glossEn?: string;
  revealed: boolean;
} | null;

export type PartyDeviceView = {
  phase: Game['phase'];
  codeRole: 'explainer' | 'teammate' | 'opponent' | 'spectator';
  youAreExplainer: boolean;
  canAct: boolean;
  canContinue: boolean;
  canReady: boolean;
  scores: [number, number];
  teamNames: [string, string];
  roundKind: string | null;
  roundNumber: number | null;
  explainerName: string | null;
  explainerDeviceId: string | null;
  remainingMs: number | null;
  lastWord: boolean;
  card: PartyCardView;
  results: NonNullable<Game['turn']>['results'];
  strokes: Stroke[];
};

function entryText(
  packs: ReturnType<typeof getAllPacks>,
  entryId: string,
): {
  text: string;
  personName?: string;
  firstUk?: string;
  lastUk?: string;
  glossUk?: string;
  glossEn?: string;
  forbidden?: string[];
} {
  for (const pack of Object.values(packs)) {
    const entry = pack.entries.find((e) => e.id === entryId);
    if (!entry) continue;
    if ('name_uk' in entry) {
      return {
        text: entry.name_uk,
        personName: entry.name_uk,
        firstUk: entry.first_uk,
        lastUk: entry.last_uk,
      };
    }
    if ('text' in entry) {
      const forbidden =
        'forbidden' in entry && Array.isArray(entry.forbidden)
          ? [...entry.forbidden]
          : undefined;
      return {
        text: entry.text,
        forbidden,
        glossUk: 'uk' in entry ? entry.uk : undefined,
        glossEn: 'en' in entry ? entry.en : undefined,
      };
    }
  }
  return { text: '…' };
}

export function projectPartyView(
  session: PartyGameSession,
  deviceId: string,
  now: number,
): PartyDeviceView {
  const { game, strokes } = session;
  const packs = getAllPacks();
  const explainer = selectExplainer(game);
  const explainerDeviceId = explainer?.id ?? null;
  const you = game.players.find((p) => p.id === deviceId) ?? null;
  const youTeam = you?.teamIndex ?? null;
  const explainerTeam = explainer?.teamIndex ?? null;

  let codeRole: PartyDeviceView['codeRole'] = 'spectator';
  if (you && explainerDeviceId === deviceId) codeRole = 'explainer';
  else if (you && explainerTeam != null && youTeam === explainerTeam) {
    codeRole = 'teammate';
  } else if (you) codeRole = 'opponent';

  const showSecret =
    codeRole === 'explainer' &&
    (game.phase === 'TURN_ACTIVE' ||
      game.phase === 'WORD_ACTIVE' ||
      game.phase === 'WORD_HIDDEN' ||
      game.phase === 'WORD_DONE' ||
      game.phase === 'COUNTDOWN' ||
      game.phase === 'TURN_READY');

  const rawCard = game.turn?.card ?? null;
  let card: PartyCardView = null;
  if (showSecret && rawCard) {
    const meta = entryText(packs, rawCard.entryId);
    card = {
      entryId: rawCard.entryId,
      text: game.phase === 'WORD_HIDDEN' ? '•••' : meta.text,
      personName: meta.personName,
      firstUk: meta.firstUk,
      lastUk: meta.lastUk,
      glossUk: meta.glossUk,
      glossEn: meta.glossEn,
      forbiddenShown: rawCard.forbiddenShown,
      part: rawCard.part,
      revealed: rawCard.revealed,
    };
  }

  const round = game.rounds[game.roundIndex] ?? null;
  const remainingMs =
    game.turn?.pausedRemainingMs != null
      ? game.turn.pausedRemainingMs
      : game.turn?.countdownEndsAt != null
        ? Math.max(0, game.turn.countdownEndsAt - now)
        : game.turn?.endsAt != null
          ? Math.max(0, game.turn.endsAt - now)
          : null;

  const activePlay =
    game.phase === 'TURN_ACTIVE' ||
    game.phase === 'WORD_ACTIVE' ||
    game.phase === 'WORD_DONE';

  const canAct =
    (codeRole === 'explainer' || codeRole === 'teammate') &&
    activePlay &&
    Boolean(game.turn?.card);

  return {
    phase: game.phase,
    codeRole,
    youAreExplainer: codeRole === 'explainer',
    canAct,
    canContinue:
      (game.phase === 'TURN_REVIEW' ||
        game.phase === 'ROUND_SUMMARY' ||
        game.phase === 'RESULT' ||
        game.phase === 'GAME_END') &&
      Boolean(you),
    canReady: game.phase === 'TURN_READY' && codeRole === 'explainer',
    scores: [game.teams[0].score, game.teams[1].score],
    teamNames: [game.teams[0].name, game.teams[1].name],
    roundKind: round?.kind ?? null,
    roundNumber: round?.number ?? null,
    explainerName: explainer?.name ?? null,
    explainerDeviceId,
    remainingMs,
    lastWord: Boolean(game.turn?.lastWord),
    card,
    results: game.turn?.results ?? [],
    strokes: round?.special === 'DRAW_CANVAS' ? strokes : [],
  };
}

export function isEngineError(err: unknown): err is EngineError {
  return err instanceof EngineError;
}
