// Head controls: a pure detector over the G2's motion sensor.
//
// The sensor is an accelerometer only (no gyro), at best 10 samples a second:
// x, y, z in g, |v| = 1 at rest. x is pitch (+ = looking up), y is roll
// (+ = right ear down), z is about +1 when level. A missing axis means 0.
// From gravity alone we get pitch and roll; turning the head (yaw) can't be
// seen, so there is no head shake.
//
//   look up   pitch >= 12° above both the resting pose and the usual level
//             one, for 250 ms (two samples in a row at least)
//   nod       TWO dips (down >= 10° and back within 1.2 s each), the second
//             ending within 1.5 s of the first: one dip is just a glance at
//             the hands
//   tilt      roll >= 18° either way and back within 1.5 s
//
// A move only counts when the head was fairly still for the 500 ms before it
// (walking, chewing and typing jiggle), |v| stays within 0.75-1.3 g, a nod's
// roll stays under 0.7 of its pitch (and the reverse for a tilt), and 900 ms
// pass between moves. The resting pose follows slowly, so a new way of
// sitting becomes the new rest. Pure: the tests feed it made-up traces.

export interface ImuSample { x?: number; y?: number; z?: number; t: number }
export type HeadEvent = "lookup" | "nod" | "tilt";
export type HeadSense = "easy" | "normal" | "firm";

const SCALE: Record<HeadSense, number> = { easy: 0.75, normal: 1, firm: 1.3 };
const deg = (r: number) => (r * 180) / Math.PI;

export interface HeadOptions { sense?: HeadSense; flip?: boolean }

interface Move { start: number; minP: number; maxP: number; maxR: number; maxAbsP: number; up: number; upStart: number; lookFired: boolean }

export class HeadDetector {
  sense: HeadSense;
  flip: boolean;
  /** The latest angles, in degrees, for the phone's test readout. */
  pitch = 0;
  roll = 0;
  rest: { p: number; r: number } | null = null;
  level: number | null = null;     // the usual level pitch, followed very slowly
  private hist: { t: number; p: number; r: number }[] = [];
  private restAt: number | null = null;    // when a new resting pose was taken up
  private shakyAt = -Infinity;
  private move: Move | null = null;
  private firstDip: number | null = null;   // when the first dip of a nod ended
  private coolUntil = -Infinity;
  private lastT = -Infinity;

  constructor(o: HeadOptions = {}) { this.sense = o.sense ?? "normal"; this.flip = !!o.flip; }

  /** Pitch above the resting pose, degrees (+ = up). */
  get fromRest(): number { return this.rest ? this.pitch - this.rest.p : 0; }

  reset() { this.rest = null; this.hist = []; this.move = null; this.firstDip = null; this.lastT = -Infinity; }

  feed(s: ImuSample): HeadEvent | null {
    const x = s.x ?? 0, y = s.y ?? 0, z = s.z ?? 0, t = s.t;
    const dt = Math.min(1000, Math.max(0, t - this.lastT));
    this.lastT = t;
    const mag = Math.hypot(x, y, z);
    if (mag < 0.75 || mag > 1.3) { this.shakyAt = t; this.move = null; return null; }
    const p = deg(Math.atan2(x, Math.hypot(y, z))) * (this.flip ? -1 : 1);
    const r = deg(Math.atan2(y, Math.hypot(x, z)));
    this.pitch = p; this.roll = r;
    this.hist.push({ t, p, r });
    while (this.hist.length && this.hist[0].t < t - 2000) this.hist.shift();
    if (!this.rest) { this.rest = { p, r }; this.restAt = t; this.level ??= Math.max(p, 0); return null; }

    const k = SCALE[this.sense];
    const dp = p - this.rest.p, dr = r - this.rest.r;
    const away = Math.abs(dp) > 4 * k || Math.abs(dr) > 4 * k;

    if (!this.move) {
      if (!away) {
        // At rest: the pose follows slowly (about 2 s), the level very slowly (about 30 s).
        const a = 1 - Math.exp(-dt / 2000);
        this.rest.p += (p - this.rest.p) * a;
        this.rest.r += (r - this.rest.r) * a;
        // A minute in a new pose: that's how he sits now, so looking up counts from here.
        if (this.restAt !== null && t - this.restAt > 60000) { this.level = this.rest.p; this.restAt = null; }
        if (this.level !== null && Math.abs(p - this.level) < 15) this.level += (p - this.level) * (1 - Math.exp(-dt / 30000));
        return null;
      }
      // A move starts: only from a still head (or as the second dip of a nod).
      const second = this.firstDip !== null && t - this.firstDip < 1500;
      if (t < this.coolUntil || (!second && !this.stillBefore(t))) {
        this.move = { start: t, minP: dp, maxP: dp, maxR: Math.abs(dr), maxAbsP: Math.abs(dp), up: 0, upStart: 0, lookFired: true };
        (this.move as Move & { dead?: boolean }).dead = true;
        return null;
      }
      this.move = { start: t, minP: dp, maxP: dp, maxR: Math.abs(dr), maxAbsP: Math.abs(dp), up: 0, upStart: 0, lookFired: false };
    }
    const m = this.move as Move & { dead?: boolean };
    m.minP = Math.min(m.minP, dp); m.maxP = Math.max(m.maxP, dp);
    m.maxR = Math.max(m.maxR, Math.abs(dr)); m.maxAbsP = Math.max(m.maxAbsP, Math.abs(dp));

    // Look up: held, and above the usual level too (so coming back up from the phone isn't one).
    const upThr = 12 * k;
    const overLevel = this.level === null || p - this.level >= upThr;
    if (!m.dead && dp >= upThr && overLevel && Math.abs(dr) < 0.7 * dp) {
      if (!m.up) m.upStart = t;
      m.up++;
      if (!m.lookFired && m.up >= 2 && t - m.upStart >= 250 - 1) { m.lookFired = true; return this.fire("lookup", t); }
    } else m.up = 0;

    if (away) {
      // Never came back (looking at the phone, typing): after 10 s that's the new rest.
      if (t - m.start > 10000) { this.rest = { p, r }; this.restAt = t; this.move = null; this.firstDip = null; }
      return null;
    }
    // Back at rest: what was it?
    this.move = null;
    const dur = t - m.start;
    if (m.dead) return null;
    if (m.minP <= -10 * k && m.maxP < 4 * k && dur <= 1200 && m.maxR < 0.7 * -m.minP) {
      if (this.firstDip !== null && t - this.firstDip <= 1500) { this.firstDip = null; return this.fire("nod", t); }
      this.firstDip = t;
      return null;
    }
    if (m.maxR >= 18 * k && dur <= 1500 && m.maxAbsP < 0.7 * m.maxR) { this.firstDip = null; return this.fire("tilt", t); }
    return null;
  }

  private fire(e: HeadEvent, t: number): HeadEvent {
    this.coolUntil = t + 900;
    if (e !== "lookup") this.firstDip = null;
    return e;
  }

  /** The 500 ms before `t`: no jolts, and pitch and roll within 4° (scaled). */
  private stillBefore(t: number): boolean {
    if (t - this.shakyAt < 500) return false;
    // The sample just before the move is often its first bit: leave it out.
    const w = this.hist.filter((h) => h.t >= t - 500 && h.t < t).slice(0, -1);
    if (!w.length || t - w[0].t < 300) return false;
    const k = SCALE[this.sense];
    const range = (a: number[]) => Math.max(...a) - Math.min(...a);
    return range(w.map((h) => h.p)) <= 4 * k && range(w.map((h) => h.r)) <= 4 * k;
  }
}

/** Gravity in g for a head at `pitch` / `roll` degrees, for tests and the phone's readout. */
export function gravity(pitch: number, roll: number): { x: number; y: number; z: number } {
  const p = (pitch * Math.PI) / 180, r = (roll * Math.PI) / 180;
  return { x: Math.sin(p), y: Math.sin(r) * Math.cos(p), z: Math.cos(r) * Math.cos(p) };
}
