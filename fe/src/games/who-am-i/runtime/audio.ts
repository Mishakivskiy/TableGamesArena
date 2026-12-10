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

export type WhoAmISound = "ok" | "skip" | "tick" | "buzzer" | "countdown";

export function playWhoAmISound(name: WhoAmISound, muted: boolean): void {
  if (muted) return;
  switch (name) {
    case "ok":
      beep(880, 90, "sine", 0.07);
      break;
    case "skip":
      beep(280, 110, "triangle", 0.06);
      break;
    case "tick":
      beep(720, 60, "square", 0.045);
      break;
    case "buzzer":
      beep(220, 280, "sawtooth", 0.1);
      setTimeout(() => beep(180, 220, "sawtooth", 0.08), 140);
      break;
    case "countdown":
      beep(520, 80, "sine", 0.05);
      break;
    default:
      break;
  }
}
