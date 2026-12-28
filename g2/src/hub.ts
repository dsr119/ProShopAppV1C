// The EDITH hub's home screen: our own take on the Even home screen, with the
// apps we've made in it. Pure helpers (no SDK, no network) so the tests run
// them as-is. The Mac's GET /app/hub supplies the credits and the weather.

export interface Credits {
  ready?: boolean;
  left?: number | null;     // dollars, null without a top-up on the Mac
  topUp?: number;
  since?: string;
  spentSince?: number;
  spentMonth?: number;
  asOf?: string | null;     // when Anthropic's numbers were last refreshed
  note?: string;
  error?: string;
}

export interface Weather { temp: number; sky: string; high: number; low: number; rain: number | null }

export interface HubInfo {
  credits: Credits | null;
  weather: Weather | { error: string } | null;
  todosOpen: number | null;
  at?: string;
}

export type AppId = "shop" | "work" | "todo" | "spec" | "edith" | "texts" | "email" | "alerts";

/** One circle on the hub. `soon`: a placeholder that isn't built yet. */
export interface HubApp { id: AppId; name: string; label: string; badge: string; detail: string; soon?: boolean }

const BOX = 27;   // characters across one half of the screen
const clip = (s: string, max = BOX) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

export const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Two rows of four circles, left to right, top row first. Change the order or the apps here. */
export function hubGrid(p: { shop: string; shopToday: number | null; work: string; workMine: number | null;
  todosOpen: number | null; hasEdith: boolean; textsUnread?: number | null;
  alerts?: number | null; alertTop?: string; mailNew?: number | null; mailAccounts?: number | null }): HubApp[] {
  const n = (x: number | null) => (x ? String(x) : "");
  return [
    { id: "shop", name: "Pro Shop", label: "Pro Shop", badge: n(p.shopToday), detail: p.shop },
    { id: "work", name: "Work Tickets", label: "Tickets", badge: n(p.workMine), detail: p.work },
    { id: "todo", name: "To-do", label: "To-do", badge: p.hasEdith ? n(p.todosOpen) : "",
      detail: !p.hasEdith ? "set code on phone" : p.todosOpen == null ? "" : `${p.todosOpen} open` },
    { id: "spec", name: "Spec sheets", label: "Specs", badge: "", detail: "say a bowler's name" },
    { id: "edith", name: "Talk to EDITH", label: "EDITH", badge: "", detail: "or hold anywhere" },
    { id: "texts", name: "Texts", label: "Texts", badge: p.hasEdith ? n(p.textsUnread ?? null) : "",
      detail: !p.hasEdith ? "set code on phone" : p.textsUnread ? `${p.textsUnread} unread` : "" },
    { id: "email", name: "Email", label: "Email", badge: p.hasEdith ? n(p.mailNew ?? null) : "",
      detail: !p.hasEdith ? "set code on phone" : p.mailAccounts === 0 ? "add an account on the Mac" : p.mailNew ? `${p.mailNew} urgent` : "" },
    { id: "alerts", name: "Alerts", label: "Alerts", badge: n(p.alerts ?? null),
      detail: p.alerts ? (p.alertTop || `${p.alerts} need you`) : p.alerts === 0 ? "all clear" : "" },
  ];
}

/** Swipes walk the circles in reading order and wrap around. */
export function moveSel(i: number, dir: "up" | "down", n = 8): number {
  return (i + (dir === "down" ? 1 : -1) + n) % n;
}

/** The time/date box: the time, the date, and the circle the ring is on. */
export function timeBox(time: string, date: string, sel: HubApp | undefined): string {
  // The pick's name is under its icon already, so when both don't fit the details win.
  const both = sel ? `${sel.label}${sel.detail ? `: ${sel.detail}` : ""}` : "";
  const line = both.length <= BOX ? both : clip(sel!.detail[0].toUpperCase() + sel!.detail.slice(1));
  return [time, date, line].join("\n");
}

/** One line of weather: "34° Cloudy · 38°/27°", rain when it's likely. */
export function weatherLine(info: HubInfo | null): string {
  const w = info?.weather;
  if (!info) return "Weather…";
  if (!w) return "No location for weather";
  if ("error" in w) return clip(`Weather: ${w.error}`);
  const rain = w.rain != null && w.rain >= 40 ? ` · ${w.rain}% rain` : "";
  const line = `${w.temp}° ${w.sky} · ${w.high}°/${w.low}°${rain}`;
  return line.length <= BOX ? line : clip(`${w.temp}° ${w.sky}${rain}`);
}

/** One line of API credits: "API: about $31.42 left". */
export function creditsLine(info: HubInfo | null, loadError: string): string {
  if (!info) return clip(loadError ? `Mac: ${loadError}` : "API credits…");
  const c = info.credits;
  if (!c) return "API credits: —";
  if (c.error) return clip(`API: ${c.error}`);
  if (!c.ready) return "API: set up on the Mac";
  if (typeof c.left === "number") return clip(`API: about ${money(c.left)} left`);
  if (typeof c.spentMonth === "number") return clip(`API: ${money(c.spentMonth)} this month`);
  return "API: set top-up on Mac";
}

/** The top-right box: weather, glasses battery, API credits. Change what it shows here. */
export function statusBox(info: HubInfo | null, battery: number | null, loadError: string, hasEdith: boolean): string {
  const batt = battery == null ? "Glasses battery —" : `Glasses ${battery}%`;
  if (!hasEdith) return `Set the glasses code\non your phone\n${batt}`;
  return [weatherLine(info), batt, creditsLine(info, loadError)].join("\n");
}

// ---------------------------------------------------------------------------
// The picked circle's marker: ▶ ◀ on each side of it, as text over the
// icon images, so moving the pick is one text call (~83 ms) instead of
// redrawing two pictures (~400 ms). One box of four lines covers both rows:
// the circles sit on its lines 1 and 4 (81 px = three 27 px lines apart).
// The font has no thin spaces, so positions are made of ideographic spaces
// (20 px) and plain ones (5 px).

export const CIRCLE_X = [72, 216, 360, 504];   // circle centres across the screen
export const MARK_PAD = 4;                      // the marker box's padding
const GAP = 6;                                  // between the circle (r 20) and a ▶

/** Spaces that take `px` pixels (to within 2.5 px). */
export function spacer(px: number): string {
  const p = Math.max(0, px);
  const wide = Math.floor(p / 20);
  return "\u3000".repeat(wide) + " ".repeat(Math.round((p - wide * 20) / 5));
}
const width = (s: string) => [...s].reduce((w, ch) => w + (ch === "\u3000" ? 20 : ch === " " ? 5 : 20), 0);

/** The marker box's four lines for circle `sel` (0-7, two rows of four). */
export function hubMarker(sel: number, r = 20): string {
  const row = sel < 4 ? 0 : 1, x = CIRCLE_X[sel % 4];
  const lead = spacer(x - r - GAP - 20 - MARK_PAD);
  const mid = spacer(x + r + GAP - MARK_PAD - width(lead) - 20);
  const line = `${lead}▶${mid}◀`;
  const lines = ["", "", "", ""];
  lines[row * 3] = line;
  return lines.join("\n");
}

/** Which apps each icon image holds: the left image has circles 1-2 of both rows, the right one 3-4. */
export const imageApps = (apps: HubApp[], image: 0 | 1): HubApp[] =>
  [apps[image * 2], apps[image * 2 + 1], apps[4 + image * 2], apps[4 + image * 2 + 1]].filter(Boolean);

/** The picked circle's place in an image (0-3), or -1 when it's in the other one. */
export function selInImage(sel: number, image: 0 | 1): number {
  const col = sel % 4, row = sel < 4 ? 0 : 1;
  if (Math.floor(col / 2) !== image) return -1;
  return row * 2 + (col % 2);
}
