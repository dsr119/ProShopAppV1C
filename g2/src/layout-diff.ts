// What changed between the page on the glasses and the one we'd draw now.
//
// A rebuild is a cut that also puts a list's highlight back on row 0 (and
// swipes inside a list are never reported, so the app can't put it back).
// So a background refresh:
//   - sends nothing when nothing changed;
//   - sends only the 1-2 texts that changed, when the rest is the same;
//   - when a list's rows changed while Doug may be scrolling it, keeps the
//     old rows on screen and says so in the title instead ("3 new · menu:
//     Refresh"), unless the list was only saying Loading… / Couldn't load /
//     All clear, which is safe to replace;
//   - otherwise rebuilds.
// Pure: no SDK, so the tests run it as-is.

type Obj = Record<string, unknown>;
type Layout = { containerTotalNum?: number; textObject?: Obj[]; listObject?: Obj[]; imageObject?: Obj[]; menuObject?: unknown };

export interface TextChange { containerID: number; containerName: string; content: string; textColor?: number }

export type LayoutDiff =
  | { kind: "same" }
  | { kind: "texts"; texts: TextChange[] }
  | { kind: "rebuild" }
  | { kind: "listChanged"; added: number; texts: TextChange[] };

/** Rows that only stand in for a list: replacing them can't move Doug's place. */
export const PLACEHOLDER = /^(Loading…|Couldn't load|All clear|No texts|Nothing|Set the |No email account|Ask Claude|No reply ideas|EDITH is thinking)/;

const parse = (l: unknown): Layout | null => {
  if (!l) return null;
  if (typeof l === "string") { try { return JSON.parse(l) as Layout; } catch { return null; } }
  return l as Layout;
};

const itemsOf = (o: Obj): string[] => {
  const ic = (o.itemContainer ?? {}) as Obj;
  return Array.isArray(ic.itemName) ? ic.itemName.map(String) : [];
};

/** A container without the parts that can change in place. */
function frame(o: Obj, kind: string): string {
  const { content: _c, textColor: _t, itemContainer, ...rest } = o;
  const ic = (itemContainer ?? {}) as Obj;
  const { itemName: _n, itemCount: _k, ...icRest } = ic;
  return JSON.stringify([kind, rest, kind === "list" ? icRest : null]);
}

export function diffLayout(shown: unknown, next: unknown, placeholder: RegExp = PLACEHOLDER): LayoutDiff {
  const a = parse(shown), b = parse(next);
  if (!a || !b) return { kind: "rebuild" };
  if (JSON.stringify(a) === JSON.stringify(b)) return { kind: "same" };
  if (a.containerTotalNum !== b.containerTotalNum) return { kind: "rebuild" };
  if (JSON.stringify(a.menuObject ?? null) !== JSON.stringify(b.menuObject ?? null)) return { kind: "rebuild" };
  const at = a.textObject ?? [], bt = b.textObject ?? [];
  const al = a.listObject ?? [], bl = b.listObject ?? [];
  const ai = a.imageObject ?? [], bi = b.imageObject ?? [];
  if (at.length !== bt.length || al.length !== bl.length || ai.length !== bi.length) return { kind: "rebuild" };
  for (let i = 0; i < ai.length; i++) if (JSON.stringify(ai[i]) !== JSON.stringify(bi[i])) return { kind: "rebuild" };
  for (let i = 0; i < at.length; i++) if (frame(at[i], "text") !== frame(bt[i], "text")) return { kind: "rebuild" };
  for (let i = 0; i < al.length; i++) if (frame(al[i], "list") !== frame(bl[i], "list")) return { kind: "rebuild" };

  const texts: TextChange[] = [];
  for (let i = 0; i < at.length; i++) {
    if (at[i].content === bt[i].content && at[i].textColor === bt[i].textColor) continue;
    const t: TextChange = { containerID: Number(bt[i].containerID), containerName: String(bt[i].containerName ?? ""), content: String(bt[i].content ?? "") };
    if (typeof bt[i].textColor === "number") t.textColor = bt[i].textColor as number;
    texts.push(t);
  }

  let added = -1;
  for (let i = 0; i < al.length; i++) {
    const old = itemsOf(al[i]), now = itemsOf(bl[i]);
    if (JSON.stringify(old) === JSON.stringify(now)) continue;
    // Only "Loading…" (or the like) was showing: nothing to lose.
    if (old.every((r) => placeholder.test(r))) return { kind: "rebuild" };
    const had = new Set(old);
    added = Math.max(added, 0) + now.filter((r) => !had.has(r)).length;
  }
  if (added >= 0) return { kind: "listChanged", added, texts };
  if (!texts.length) return { kind: "same" };
  if (texts.length <= 2) return { kind: "texts", texts };
  return { kind: "rebuild" };
}

/** The title of a list whose rows changed under Doug's finger. */
export function staleTitle(title: string, added: number): string {
  const base = title.replace(/\s·\s(\d+ new|changed) · menu: Refresh$/, "");
  return `${base} · ${added ? `${added} new` : "changed"} · menu: Refresh`;
}
