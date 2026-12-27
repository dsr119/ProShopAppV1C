// The swipe gate. One long swipe on the G2 can arrive as several scroll
// events; on the hub, the board and a spec sheet that would jump two or three
// places. So the first event acts at once, then the same direction is ignored
// until there's a 200 ms gap (at most 700 ms: a swipe held that long means
// "keep going"). The other direction always acts at once. The number wheel
// lets a long swipe run: only events under 90 ms apart are folded.

export interface GateRule { quiet: number; max: number }

export const GATE_DEFAULT: GateRule = { quiet: 200, max: 700 };
export const GATE_WHEEL: GateRule = { quiet: 90, max: 90 };

export class SwipeGate {
  private dir = "";
  private last = -Infinity;
  private start = -Infinity;

  accept(dir: string, now: number, rule: GateRule = GATE_DEFAULT): boolean {
    if (dir !== this.dir) { this.dir = dir; this.last = now; this.start = now; return true; }
    const sameSwipe = now - this.last < rule.quiet && now - this.start < rule.max;
    this.last = now;
    if (sameSwipe) return false;
    this.start = now;
    return true;
  }

  reset() { this.dir = ""; this.last = -Infinity; this.start = -Infinity; }
}
