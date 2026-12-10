import { API_URL, WS_URL } from "@/shared/api/config";
import type { DifficultyShift, RoundKind } from "../engine";
import type { MultiSeat } from "./lobbyTypes";

export type PartyOptions = {
  roundCounts: Record<RoundKind, number>;
  difficultyShift: DifficultyShift;
  tabooForbiddenCount: number;
  teamNames: [string, string];
};

export type PartySnapshot = {
  code: string;
  hostDeviceId: string;
  seats: MultiSeat[];
  options: PartyOptions;
  enabledRounds: RoundKind[];
  planTotal: number;
};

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
  phase: string;
  codeRole: "explainer" | "teammate" | "opponent" | "spectator";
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
  results: Array<{
    entryId: string;
    outcome: string;
    points: number;
  }>;
  strokes: Array<Array<[number, number]>>;
};

export type PartyServerMessage =
  | { type: "hello"; code: string; deviceId: string }
  | {
      type: "lobby";
      lobby: PartySnapshot;
      canStart: boolean;
    }
  | {
      type: "view";
      view: PartyDeviceView;
      hostDeviceId: string;
    }
  | { type: "error"; errorCode: string; errorMessage: string }
  | { type: "pong" }
  | { type: "closed"; reason: string };

export type PartyClientMessage =
  | { type: "setName"; name: string }
  | { type: "setTeam"; teamIndex: 0 | 1 | null }
  | { type: "setReady"; ready: boolean }
  | { type: "setOptions"; options: Partial<PartyOptions> }
  | { type: "leave" }
  | { type: "start" }
  | { type: "ready" }
  | { type: "guessed" }
  | { type: "skip" }
  | { type: "forbidden" }
  | { type: "continue" }
  | { type: "confirmReview" }
  | { type: "nextWord" }
  | { type: "reveal" }
  | { type: "notGuessed" }
  | { type: "personPart"; part: "first" | "last"; value: boolean }
  | { type: "endGame" }
  | { type: "stroke"; points: Array<[number, number]> }
  | { type: "clearCanvas" }
  | { type: "ping" };

export function partyApiBase(): string {
  return (API_URL || "http://localhost:8787").replace(/\/$/, "");
}

export function partyWsBase(): string {
  if (WS_URL) return WS_URL.replace(/\/$/, "");
  return partyApiBase().replace(/^http/, "ws");
}

export async function createEliasParty(input: {
  deviceId: string;
  name: string;
}): Promise<{ code: string; lobby: PartySnapshot }> {
  const res = await fetch(`${partyApiBase()}/elias-party`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => null)) as {
    ok?: boolean;
    code?: string;
    lobby?: PartySnapshot;
    errorMessage?: string;
  } | null;
  if (!res.ok || !body?.code || !body.lobby) {
    throw new Error(body?.errorMessage ?? "CREATE_FAILED");
  }
  return { code: body.code, lobby: body.lobby };
}

export function eliasPartyWsUrl(input: {
  code: string;
  deviceId: string;
  name: string;
}): string {
  const params = new URLSearchParams({
    deviceId: input.deviceId,
    name: input.name,
  });
  return `${partyWsBase()}/elias-party/${encodeURIComponent(input.code)}/ws?${params}`;
}
