// One spoken turn: its id, and how long each step took. Each recording gets a
// new id, so a late transcript or answer from an older turn can be told apart
// (and dropped) when Doug has already started talking again. The times go to
// the Mac (POST /app/timing) as whole milliseconds, never with any words.
//
// Pure, for the tests.

let n = 0;
export function newTurnId(now = Date.now()): string {
  n = (n + 1) % 1296;
  return `${(now % 2176782336).toString(36)}${n.toString(36)}`.slice(-12);
}

export type Mark = "start" | "release" | "heard" | "sent" | "answer" | "spoke";

export interface Timing { turn: string; held?: number; listen?: number; confirm?: number; ask?: number; speakStart?: number; total?: number }

export class TurnClock {
  id = "";
  private at: Partial<Record<Mark, number>> = {};
  private sent = false;

  begin(id: string, now = Date.now()) { this.id = id; this.at = { start: now }; this.sent = false; }

  mark(id: string, step: Mark, now = Date.now()) {
    if (id && id === this.id && this.at[step] === undefined) this.at[step] = now;
  }

  /** The numbers for this turn, once: null if it's already been reported or never got an answer. */
  report(id: string): Timing | null {
    if (!id || id !== this.id || this.sent) return null;
    const a = this.at;
    if (a.answer === undefined) return null;
    this.sent = true;
    const gap = (from?: number, to?: number) => (from !== undefined && to !== undefined && to >= from ? Math.round(to - from) : undefined);
    const out: Timing = { turn: this.id };
    const put = (k: keyof Omit<Timing, "turn">, v?: number) => { if (v !== undefined && v <= 600000) out[k] = v; };
    put("held", gap(a.start, a.release));
    put("listen", gap(a.release, a.heard));
    put("confirm", gap(a.heard, a.sent));
    put("ask", gap(a.sent, a.answer));
    put("speakStart", gap(a.answer, a.spoke));
    put("total", gap(a.release, a.spoke ?? a.answer));
    return out;
  }
}
