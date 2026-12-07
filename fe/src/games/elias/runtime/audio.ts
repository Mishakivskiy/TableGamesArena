/** Short beeps via Web Audio API — no sound files. */

let ctx: AudioContext | null = null;
let unlocked = false;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

/** Call from a user gesture (Start) so iOS allows audio. */
export async function unlockAudio(): Promise<void> {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") {
    try {
      await c.resume();
    } catch {
      /* ignore */
    }
  }
  unlocked = true;
}

function beep(
  freq: number,
  durationMs: number,
  type: OscillatorType = "sine",
  gain = 0.08,
): void {
  if (!unlocked) return;
  const c = getCtx();
  if (!c || c.state !== "running") return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g);
  g.connect(c.destination);
  const t = c.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + durationMs / 1000);
  osc.start(t);
  osc.stop(t + durationMs / 1000 + 0.02);
}

export type EliasSound =
  | "tick"
  | "buzzer"
  | "ok"
  | "fail"
  | "burn"
  | "countdown"
  | "warn10";

export function playEliasSound(name: EliasSound, muted: boolean): void {
  if (muted) return;
  switch (name) {
    case "warn10":
      beep(880, 120, "square", 0.06);
      break;
    case "buzzer":
      beep(220, 350, "sawtooth", 0.1);
      setTimeout(() => beep(180, 250, "sawtooth", 0.08), 120);
      break;
    case "ok":
      beep(660, 80, "sine", 0.05);
      break;
    case "fail":
      beep(300, 100, "triangle", 0.05);
      break;
    case "burn":
      beep(140, 200, "sawtooth", 0.08);
      break;
    case "countdown":
      beep(520, 60, "sine", 0.04);
      break;
    case "tick":
      beep(1000, 30, "square", 0.03);
      break;
    default:
      break;
  }
}
