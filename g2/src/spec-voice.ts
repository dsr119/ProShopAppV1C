// Changing a spec sheet by voice while it's open: "change her thumb hole to
// 31/32", "middle span cut to cut four and fifteen thirty-seconds", "ring
// lateral pitch 3/8 left". Pure helpers, no SDK or network, so the tests can
// run them as-is.
//
// A change heard here never saves by itself: it opens the same Was / New
// screen as the wheel, and only a press there saves. When the words don't
// name one number on the sheet, or the size isn't one ProshopSpeccy takes,
// EDITH asks instead of guessing.

import { val, type SpanMode, type SpecPart, type Snapshot } from "./spec.ts";
import { editFields, inches, parseInches, wheelFor, type EditField, type WheelValue } from "./spec-edit.ts";

export type SpokenChange =
  | { field: EditField; value: WheelValue; index: number }
  | { field: EditField; open: true }           // a number named, no amount: open its wheel
  | { ask: string };

// ---------------------------------------------------------------------------
// Spoken amounts
// ---------------------------------------------------------------------------

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60 };

/**
 * Words to tokens: fraction words become "/32" and the like (Deepgram writes
 * thirty-seconds as "30 seconds", "32nds" or "thirty seconds"), number words
 * become digits.
 */
export function amountTokens(words: string): string[] {
  let t = ` ${words.toLowerCase().replace(/[,;:!?"“”]/g, " ").replace(/(\d)\.(?!\d)/g, "$1 ").replace(/-/g, " ")} `;
  const den = (re: RegExp, d: number) => { t = t.replace(re, ` /${d} `); };
  den(/\b(?:thirty|30|32|thirty two)\s*(?:seconds?|secs?)\b/g, 32);
  den(/\b32\s*(?:nds?|ths?)\b/g, 32);
  den(/\b(?:sixty|60|64|sixty four)\s*(?:fourths?|forths?|fours)\b/g, 64);
  den(/\b64\s*ths?\b/g, 64);
  den(/\b(?:sixteenths?|16\s*ths?)\b/g, 16);
  den(/\b(?:eighths?|eights|8\s*ths?)\b/g, 8);
  den(/\b(?:quarters?|fourths?)\b/g, 4);
  den(/\b(?:halves|half)\b/g, 2);
  const raw = t.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i];
    if (w in TENS) {
      const next = raw[i + 1];
      if (next && next in UNITS && UNITS[next] > 0 && UNITS[next] < 10) { out.push(String(TENS[w] + UNITS[next])); i++; }
      else out.push(String(TENS[w]));
    } else if (w in UNITS) out.push(String(UNITS[w]));
    else if ((w === "a" || w === "an") && raw[i + 1]?.startsWith("/")) out.push("1");
    else out.push(w);
  }
  return out;
}

const isNum = (w: string) => /^\d+(?:\.\d+)?$/.test(w);
const isDen = (w: string) => /^\/\d+$/.test(w);
const isFrac = (w: string) => /^\d+\/\d+$/.test(w);

/**
 * The amount in the words, as "4 15/32"; null when there's none. "?" when
 * there are numbers but they don't make one amount ("4 15").
 */
export function spokenAmount(words: string): string | null {
  const toks = amountTokens(words);
  const numeric = (w: string) => isNum(w) || isDen(w) || isFrac(w);
  // The last run of number tokens (with "and" inside it) is the amount.
  let end = toks.length;
  while (end > 0 && !numeric(toks[end - 1])) end--;
  if (!end) return null;
  let start = end;
  while (start > 0) {
    const w = toks[start - 1];
    if (numeric(w)) { start--; continue; }
    if (w === "and" && start - 2 >= 0 && isNum(toks[start - 2])) { start--; continue; }
    break;
  }
  const run = toks.slice(start, end).filter((w) => w !== "and");
  if (!run.length) return null;
  const tidy = (whole: number, n: number, d: number) => {
    if (!d || n >= d * 4) return "?";
    const p = parseInches(`${n}/${d}`)!;
    return inches(whole * p.d + p.n, p.d);
  };
  const [a, b, c] = run;
  if (run.length === 1 && isNum(a)) return a.includes(".") ? decimal(a) : a;
  if (run.length === 1 && isFrac(a)) { const [n, d] = a.split("/").map(Number); return tidy(0, n, d); }
  if (run.length === 2 && isNum(a) && isDen(b)) return tidy(0, Number(a), Number(b.slice(1)));
  if (run.length === 2 && isNum(a) && isFrac(b)) { const [n, d] = b.split("/").map(Number); return tidy(Number(a), n, d); }
  if (run.length === 3 && isNum(a) && isNum(b) && isDen(c)) return tidy(Number(a), Number(b), Number(c.slice(1)));
  return "?";
}

function decimal(text: string): string {
  const p = parseInches(text);
  return p ? inches(p.n, p.d) : "?";
}

// ---------------------------------------------------------------------------
// Which number
// ---------------------------------------------------------------------------

const VERB = /\b(change|changed|set|make|update|put|edit|move|switch|correct|fix)\b/i;

/**
 * The change asked for in these words, with the sheet open on `part` (and on
 * the span part, `spanMode`). null when the words aren't about changing the
 * sheet, so they go on to EDITH as usual.
 */
export function spokenChange(words: string, s: Snapshot, part: SpecPart, spanMode: SpanMode | null): SpokenChange | null {
  const w = ` ${words.toLowerCase().replace(/[.,!?;:"“”]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ")} `;
  const has = (re: RegExp) => re.test(w);
  const finger = has(/\b(middle|mid)\b/) ? "middle" : has(/\b(ring)\b/) ? "ring" : has(/\b(thumb)\b/) ? "thumb" : null;
  const spanType: SpanMode | null = has(/\bcut to outer\b|\bcto\b|\bcut outer\b/) ? "cut_to_outer"
    : has(/\bcut to cut\b|\bcut cut\b/) ? "cut_to_cut" : has(/\bfull( span)?\b/) ? "full_span" : null;
  const what = has(/\bslug\b/) ? "slug"
    : has(/\bbridge\b/) ? "bridge"
    : has(/\bgrip size\b|\bgrip\b/) && !has(/\bgrip type\b/) ? "grip"
    : has(/\bspan\b/) || spanType ? "span"
    : has(/\blateral\b|\blat\b/) ? "lateral"
    : has(/\bhole\b/) ? "hole"
    : has(/\bpitch\b|\bforward\b|\breverse\b|\bfwd\b|\brev\b/) ? "pitch"
    : null;
  const amount = spokenAmount(w);
  const verb = VERB.test(w);
  // Asks for EDITH ("work order to plug the thumb hole") aren't sheet changes.
  if (has(/\b(work orders?|orders?|tickets?|appointments?|to ?dos?|remind(er)?|texts?|message|email|plug|book|schedule|call|drill)\b/)) return null;
  if (!what) return verb && has(/\b(specs?|spec sheet|sheet|measurements?|number)\b/)
    ? { ask: "Which number? Say it like \"thumb hole to 31/32\" or \"middle span cut to cut to 4 1/2\"." } : null;
  if (amount === null && !verb) return null;

  // The number named, using the part on screen when the words leave it open.
  let key: string | null = null;
  let ask = "";
  const onFinger = part === "thumb" ? "thumb" : null;
  const f = finger ?? onFinger;
  if (what === "slug") key = "thumb_od";
  else if (what === "bridge") key = "bridge";
  else if (what === "grip") {
    if (f === "middle" || f === "ring") key = `${f}_grip_size`;
    else ask = "Middle or ring grip size?";
  }
  else if (what === "hole") {
    if (f) key = `${f}_hole`;
    else ask = "Which hole: middle, ring or thumb?";
  } else if (what === "span") {
    const fing = finger === "middle" || finger === "ring" ? finger : null;
    const type = spanType ?? (part === "span" ? spanMode : null) ?? ((val(s, "span_type") as SpanMode) || null);
    if (!fing) ask = "Middle or ring span?";
    else if (!type) ask = "Which span: full, cut to cut or cut to outer?";
    else key = `${fing}_${type}`;
  } else {
    // Pitches: lateral or forward/reverse; the direction words can say which.
    const dirWord = has(/\b(left|right)\b/) ? "lateral" : has(/\b(forward|reverse|fwd|rev)\b/) ? "fr" : null;
    const kind = what === "pitch" ? dirWord : what;
    if (!f) ask = "Which finger's pitch: middle, ring or thumb?";
    else if (!kind) ask = `${cap(f)} lateral or forward/reverse pitch?`;
    else key = `${f}_${kind === "lateral" ? "lateral" : "fr"}_pitch`;
  }
  if (!key) return { ask };

  const field = editFields(s).find((x) => x.key === key);
  if (!field) return { ask: notOnSheet(key, s) };
  if (amount === null) return { field, open: true };
  if (amount === "?") return { ask: `I didn't catch a size for the ${field.label.toLowerCase()}. Say it like "31/32" or "4 and 15/32".` };

  const wheel = wheelFor(field, s);
  let dir: string | undefined;
  if (field.kind !== "length") {
    const said = field.kind === "lateral" ? (has(/\bleft\b/) ? "left" : has(/\bright\b/) ? "right" : "")
      : has(/\b(reverse|rev)\b/) ? "reverse" : has(/\b(forward|fwd)\b/) ? "forward" : "";
    const v = s[field.key];
    const kept = v && typeof v === "object" && v.dir && v.dir !== "none" ? v.dir : "";
    dir = amount === "0" ? "none" : said || kept;
    if (!dir) return { ask: `${amount} which way: ${field.kind === "lateral" ? "left or right" : "forward or reverse"}?` };
  }
  const p = parseInches(amount)!;
  const index = wheel.findIndex((x) => {
    const q = parseInches(x.entered);
    return !!q && q.n * p.d === p.n * q.d && (field.kind === "length" || x.entered === "0" || x.dir === dir);
  });
  if (index < 0) return { ask: `${amount} isn't a ${field.label.toLowerCase()} ProshopSpeccy takes (${range(wheel)}).` };
  return { field, value: wheel[index], index };
}

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

function range(wheel: WheelValue[]): string {
  if (wheel.length <= 4) return wheel.map((x) => x.entered).reverse().join(", ");
  const ends = [wheel[wheel.length - 1], wheel[0]];
  return ends.map((x) => x.label).join(" to ");
}

function notOnSheet(key: string, s: Snapshot): string {
  if (key === "thumb_hole" || key === "thumb_od") {
    const insert = val(s, "thumb_insert_type");
    if (insert) return `This sheet has a ${insert} insert, which has no ${key === "thumb_od" ? "slug" : "thumb hole"} size in ProshopSpeccy.`;
  }
  if (key.endsWith("_grip_size")) return "This sheet has no finger grips, so there's no grip size.";
  if (val(s, "thumb_mode") === "no_thumb") return "This is a no-thumb sheet: no spans or thumb.";
  return "That number isn't on this sheet.";
}
