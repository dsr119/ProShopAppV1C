// Which EDITH hears you. The Mac mini at home (OpenClaw, the same agent as
// "Hey Even") comes first. The shop's voice function in Supabase is the
// fallback for when the Mac can't be reached, if its password is filled in.
//
// The choice is made while turning the audio into words, before anything can
// be changed, and the confirmed words go to that same one. A request is never
// sent again to the other: the first may already have done it.

export type Route = "mac" | "shop";

export interface RouteState {
  mac: boolean;          // the glasses code is filled in
  shop: boolean;         // the EDITH password is filled in
  macDownUntil: number;  // skip the Mac until then, after it didn't answer
  talkingTo: Route | null;   // mid-conversation: whoever asked gets the answer
}

export function routes(s: RouteState, now = Date.now()): Route[] {
  if (s.talkingTo === "mac" && s.mac) return ["mac"];
  if (s.talkingTo === "shop" && s.shop) return ["shop"];
  if (!s.mac) return s.shop ? ["shop"] : [];
  if (!s.shop) return ["mac"];
  return now < s.macDownUntil ? ["shop", "mac"] : ["mac", "shop"];
}

/** Try each in turn; the first that answers wins. Throws the first error if none does. */
export async function firstThatHears<T>(order: Route[], hear: (r: Route) => Promise<T>,
  onFail: (r: Route) => void = () => {}): Promise<{ route: Route; out: T }> {
  let first: unknown;
  for (const route of order) {
    try { return { route, out: await hear(route) }; }
    catch (err) { first ??= err; onFail(route); }
  }
  throw first ?? new Error("Set the glasses code on your phone first");
}

/** The glasses code (48 hex digits) pasted into the password box goes where it belongs. */
export function sortCodes(code: string, password: string): { code: string; password: string } {
  return /^[0-9a-f]{48}$/i.test(password) ? { code: code || password, password: "" } : { code, password };
}
