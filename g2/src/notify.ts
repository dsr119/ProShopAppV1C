// Notices: the ONE way anything pops up on the glasses (texts, urgent email,
// an appointment in 15 minutes, a late answer from EDITH, and what the
// location and ticket work adds). Pure: no SDK, no timers, so the tests run
// it as-is; main.ts draws the pop-up and decides when the screen is free.
//
//   now    pops up (a text from a person while pop-ups are on; an appointment
//          in 15 minutes; a location reminder; EDITH's late answer)
//   soon   pops up only while the screen is on and free (urgent email, a new
//          work ticket for Doug)
//   quiet  never pops up: the badge and the NOW line show it
//
// Several texts from one person wait as one ("Sarah (3)"). Held while Doug is
// recording, sending, changing a number or talking to EDITH; shown when he's
// free. One that has waited 10 minutes goes straight to Alerts. Never twice
// for the same key. The quiet hour holds everything but location reminders and
// the 15-minute appointment notice.

export type NoticeKind = "text" | "mail" | "appt" | "ticket" | "todo" | "place" | "edith";
export type NoticeLevel = "now" | "soon" | "quiet";

export interface Notice {
  key: string;
  kind: NoticeKind;
  who: string;
  body: string;
  at: number;               // ms since 1970, when it happened
  level: NoticeLevel;
  chatId?: string;
  count?: number;           // texts folded into this one
  keys?: string[];          // every key folded in
  press?: string;           // what a press does, when it isn't "open" (a short reminder: "done")
  data?: unknown;           // what opening it needs (an email, an appointment's details…)
}

export interface NoticeCtx {
  now: number;
  free: boolean;            // nothing is being recorded, sent, edited or asked
  screenOn: boolean;        // the lenses aren't blank
  quietUntil: number;       // ms; the quiet hour
}

export const STALE_MS = 10 * 60000;
export const NOTICE_SHOW_MS = 12000;
const KEEP = 100;

const keysOf = (n: Notice) => n.keys ?? [n.key];

export class Notices {
  waiting: Notice[] = [];
  private shown: string[];

  constructor(shown: string[] = []) { this.shown = shown.slice(-KEEP); }

  /** Already popped up (or shown in Alerts / Texts). */
  seen(key: string): boolean { return this.shown.includes(key); }

  /** The keys to keep on the phone, so a restart doesn't pop everything up again. */
  shownKeys(): string[] { return this.shown.slice(-KEEP); }

  /** Something new. Returns true when it may pop up. */
  post(n: Notice): boolean {
    if (this.seen(n.key) || this.waiting.some((w) => keysOf(w).includes(n.key))) return false;
    if (n.level === "quiet") return false;
    if (n.kind === "text" && n.chatId) {
      const same = this.waiting.find((w) => w.kind === "text" && w.chatId === n.chatId);
      if (same) {
        same.count = (same.count ?? 1) + 1;
        same.keys = [...keysOf(same), n.key];
        same.body = n.body;
        same.at = Math.max(same.at, n.at);
        same.data = n.data ?? same.data;
        if (n.level === "now") same.level = "now";
        return true;
      }
    }
    this.waiting.push({ ...n });
    return true;
  }

  /** May this one pop up now? */
  allowed(n: Notice, c: NoticeCtx): boolean {
    if (c.now < c.quietUntil && n.kind !== "place" && !(n.kind === "appt" && n.level === "now")) return false;
    if (!c.free) return false;
    if (n.level === "soon") return c.screenOn;
    return n.level === "now";
  }

  /** Drops the ones that waited too long (they're in Alerts already). */
  expire(now: number): Notice[] {
    const old = this.waiting.filter((n) => now - n.at > STALE_MS);
    this.waiting = this.waiting.filter((n) => now - n.at <= STALE_MS);
    for (const n of old) this.remember(keysOf(n));
    return old;
  }

  /** What may pop up now, oldest first. */
  ready(c: NoticeCtx): Notice[] {
    this.expire(c.now);
    return this.waiting.filter((n) => this.allowed(n, c));
  }

  /** The next pop-up after `afterKey` (or the first), with "1 of 3". */
  next(c: NoticeCtx, afterKey = ""): { notice: Notice; index: number; total: number } | null {
    const list = this.ready(c);
    if (!list.length) return null;
    const at = afterKey ? list.findIndex((n) => n.key === afterKey) : -1;
    const i = at >= 0 ? (at + 1) % list.length : 0;
    return { notice: list[i], index: i + 1, total: list.length };
  }

  /** It popped up: never again. */
  markShown(n: Notice) {
    this.remember(keysOf(n));
    this.waiting = this.waiting.filter((w) => w !== n && w.key !== n.key);
  }

  /** Alerts or Texts showed these: they no longer pop up. */
  markKeys(keys: string[]): boolean {
    const fresh = keys.filter((k) => !this.seen(k));
    if (!fresh.length) return false;
    this.remember(fresh);
    this.waiting = this.waiting.filter((w) => !keysOf(w).every((k) => this.seen(k)));
    return true;
  }

  private remember(keys: string[]) {
    for (const k of keys) if (!this.shown.includes(k)) this.shown.push(k);
    if (this.shown.length > KEEP) this.shown = this.shown.slice(-KEEP);
  }
}

/** A text from a person (not a group, not a 5-6 digit short code) may pop up. */
export function fromPerson(c: { group: boolean; id: string; name: string }): boolean {
  if (c.group) return false;
  const digits = (s: string) => s.replace(/[^\d]/g, "");
  const short = (s: string) => /^\+?\d{5,6}$/.test(s.replace(/[\s-]/g, "")) && digits(s).length <= 6;
  return !short(c.name) && !short(c.id.replace(/^.*;/, ""));
}

/** The pop-up's words: who (and how many), "1 of 3", what they said, what a press does. */
export function noticeWords(n: Notice, index = 1, total = 1, canReply = false): string {
  const label: Record<NoticeKind, string> = { text: "Text", mail: "Email", appt: "Appointment", ticket: "Ticket", todo: "To-do",
    place: "Reminder", edith: "EDITH" };
  const who = `${label[n.kind]} · ${n.who}${(n.count ?? 1) > 1 ? ` (${n.count})` : ""}${total > 1 ? ` · ${index} of ${total}` : ""}`;
  const body = n.body.length > 140 ? `${n.body.slice(0, 139)}…` : n.body;
  const what = n.kind === "text" && canReply ? "Press: reply · Hold: say a reply · Double: later"
    : total > 1 ? `Press: ${n.press ?? "open"} · Swipe: next · Double: later` : `Press: ${n.press ?? "open"} · Double: later`;
  return `${who}\n${body}\n${what}`;
}
