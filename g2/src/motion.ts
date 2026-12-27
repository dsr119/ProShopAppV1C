// Movement that means something: small frames for the voice pop-up, drawn
// as text (a page can't animate; only words inside it can change).
//
//   listening   a live level bar from the mic (▁▂▃▄▅▆▇ over the last ~12
//               windows), at most 4 frames a second
//   thinking    a running ● ○ ○, and the seconds after 5 s, 2-3 a second
//   countdown   a shrinking ━━━── bar before a hands-free command is sent
//
// The frames are pure functions; Ticker is the one timer that drives them, so
// a page or step change stops everything at once (the tests check that no
// timer is left running). Frames are coalesced by the painter: a frame never
// waits behind a real update, the newest words always win.

const BARS = "▁▂▃▄▅▆▇";

/** How loud one window of 16-bit little-endian mono PCM is, 0-1 (log scale, so speech fills the bar). */
export function pcmLevel(pcm: Uint8Array): number {
  const n = Math.floor(pcm.length / 2);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    let v = pcm[2 * i] | (pcm[2 * i + 1] << 8);
    if (v >= 32768) v -= 65536;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / n) / 32768;
  if (rms <= 0) return 0;
  // -60 dB → 0, -10 dB → 1
  return Math.max(0, Math.min(1, (20 * Math.log10(rms) + 60) / 50));
}

/** The level bar: one block per window, newest on the right. */
export function levelBar(levels: number[], n = 12): string {
  const last = levels.slice(-n);
  const pad = Array(Math.max(0, n - last.length)).fill(0);
  return [...pad, ...last].map((l) => BARS[Math.max(0, Math.min(BARS.length - 1, Math.round(l * (BARS.length - 1))))]).join("");
}

/** The running dots, plus the seconds once it's taken more than 5. */
export function thinkingDots(tick: number, elapsedMs: number): string {
  const i = ((tick % 3) + 3) % 3;
  const dots = [0, 1, 2].map((d) => (d === i ? "●" : "○")).join(" ");
  return elapsedMs > 5000 ? `${dots}  ${Math.floor(elapsedMs / 1000)}s` : dots;
}

/** The countdown bar: full at the start, empty when it's sent. */
export function countdownBar(leftMs: number, totalMs: number, width = 12): string {
  const k = Math.max(0, Math.min(width, Math.ceil((leftMs / totalMs) * width)));
  return "━".repeat(k) + "─".repeat(width - k);
}

/** The one timer behind the frames. start() replaces whatever ran before. */
export class Ticker {
  static live = 0;                 // timers running right now, over all tickers (for the tests)
  private id: ReturnType<typeof setInterval> | null = null;
  mode = "";
  tick = 0;
  since = 0;

  start(mode: string, everyMs: number, frame: (t: Ticker) => void, now = Date.now()) {
    if (this.mode === mode && this.id) return;
    this.stop();
    this.mode = mode;
    this.tick = 0;
    this.since = now;
    Ticker.live++;
    this.id = setInterval(() => { this.tick++; frame(this); }, everyMs);
  }

  stop() {
    if (this.id) { clearInterval(this.id); this.id = null; Ticker.live--; }
    this.mode = "";
  }

  get running() { return !!this.id; }
}
