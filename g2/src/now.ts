// The hub's NOW line, between the top boxes and the icons: the one thing
// that matters most right now. Honest about what it doesn't know: "All clear"
// only when every feed that's set up answered lately; otherwise it says which
// one is offline and since when. Pure, for the tests.

export interface Feed {
  name: string;             // "Texts", "Email", "Shop", "To-do", "Mac"
  setUp: boolean;           // only feeds that are set up count
  okAt: number | null;      // ms, the last good load
  failedAt: number | null;  // ms, when it started failing (null while it works)
  everyMs: number;          // how often it's loaded
}

export const FRESH_MS = 3 * 60000;

const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(/\s?([AP])M$/, (_m, x: string) => x.toLowerCase());

/** A feed counts as fresh if it loaded within 3 minutes (or two of its own rounds, for slow ones). */
export function staleFeeds(feeds: Feed[], now: number): Feed[] {
  return feeds.filter((f) => f.setUp && (f.failedAt !== null || f.okAt === null || now - f.okAt > Math.max(FRESH_MS, 2 * f.everyMs + 30000)));
}

export function nowLine(p: { top?: string; count: number; feeds: Feed[]; now: number }): string {
  const clip = (s: string, n = 52) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
  if (p.top) return clip(`NOW ${p.count > 1 ? `(${p.count}) ` : ""}· ${p.top}`);
  const stale = staleFeeds(p.feeds, p.now);
  if (!stale.length) return "All clear";
  const f = stale[0];
  const since = f.failedAt ?? f.okAt;
  const more = stale.length > 1 ? ` (+${stale.length - 1})` : "";
  if (since == null) return clip(`${f.name}: not loaded yet${more}`);
  return clip(`${f.name} offline since ${time(since)}${more}`);
}
