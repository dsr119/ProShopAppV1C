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

export type AppId = "shop" | "work" | "todo" | "spec" | "edith";

export interface HubApp { id: AppId; name: string; detail: string }

const BOX = 27;   // characters across one half of the screen
const clip = (s: string, max = BOX) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

export const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "9:02 PM" today, "Tue" before that, in New York time, for "as of".
function asOfTime(iso: string, now: Date): string {
  const d = new Date(iso);
  const opts = { timeZone: "America/New_York" } as const;
  const sameDay = d.toLocaleDateString("en-CA", opts) === now.toLocaleDateString("en-CA", opts);
  return sameDay ? d.toLocaleTimeString("en-US", { ...opts, hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { ...opts, weekday: "short" });
}

/** The credits box, three lines: how fresh, what's left, this month's spend. */
export function creditsBox(info: HubInfo | null, loadError: string, now = new Date()): string {
  const head = "API CREDITS";
  if (!info) return `${head}\n${loadError ? clip(loadError, BOX * 2) : "Loading…"}`;
  const c = info.credits;
  if (!c) return `${head}\n—`;
  if (c.error) return `${head}\n${clip(`Couldn't read: ${c.error}`, BOX * 2)}`;
  if (!c.ready) return `${head}\n${clip(c.note || "Set up on the Mac", BOX * 2)}`;
  const lines = [c.asOf ? `${head} · as of ${asOfTime(c.asOf, now)}` : head];
  if (typeof c.left === "number") lines.push(`About ${money(c.left)} left`);
  else lines.push("Set top-up on the Mac");
  if (typeof c.spentMonth === "number") lines.push(`${money(c.spentMonth)} spent this month`);
  return lines.map((l) => clip(l)).join("\n");
}

/** The weather box. Null weather: the phone hasn't shared where it is and the Mac has no spot set. */
export function weatherBox(info: HubInfo | null): string {
  const w = info?.weather;
  if (!info) return "WEATHER\n…";
  if (!w) return "WEATHER\nLet the Even app use\nlocation, or set it on Mac";
  if ("error" in w) return `WEATHER\n${clip(w.error, BOX * 2)}`;
  const lines = [`${w.temp}° ${w.sky}`.trim(), `High ${w.high}° · Low ${w.low}°`];
  if (w.rain != null && w.rain >= 20) lines.push(`${w.rain}% chance of rain`);
  return lines.map((l) => clip(l)).join("\n");
}

/** The top line: time, date, glasses battery, and what holding does. */
export function hubHead(time: string, date: string, battery: number | null, hint: string): string {
  const batt = battery == null ? "" : ` · Glasses ${battery}%`;
  return `${time} · ${date}${batt}   ${hint}`;
}

/** The apps, in the order they're listed. */
export function hubApps(p: { shop: string; work: string; todosOpen: number | null; hasEdith: boolean }): HubApp[] {
  return [
    { id: "shop", name: "Pro Shop", detail: p.shop },
    { id: "work", name: "Work Tickets", detail: p.work },
    { id: "todo", name: "To-do", detail: !p.hasEdith ? "set code on phone" : p.todosOpen == null ? "" : `${p.todosOpen} open` },
    { id: "spec", name: "Spec sheets", detail: "say a name" },
    { id: "edith", name: "Talk to EDITH", detail: "or hold anywhere" },
  ];
}

export const appLabel = (a: HubApp) => clip(`▶ ${a.name}${a.detail ? ` · ${a.detail}` : ""}`, 64);
