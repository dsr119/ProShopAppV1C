// Changing a spec sheet on the glasses: pure helpers, no SDK or network, so
// the tests can run them as-is.
//
// Only the numbers on the sheet can be changed here (spans, pitches, holes,
// grip sizes, bridge, slug), each on a wheel of the same values the
// ProshopSpeccy editor offers: swipe to turn it, press to see old → new,
// press again to save. Saving goes through ProshopSpeccy's own
// save_fit_revision, which adds a new revision and keeps every old one.

import { gripNumber, noThumb, val, type Snapshot, type SnapValue, type Stored } from "./spec.ts";

export type EditKind = "length" | "lateral" | "fr";

export interface EditField {
  key: string;
  label: string;
  kind: EditKind;
}

/** One stop on a wheel: the value as saved, and how it reads. */
export interface WheelValue {
  entered: string;
  dir?: string;
  label: string;
}

// ---------------------------------------------------------------------------
// Fractions, written the way ProshopSpeccy writes them ("4 15/32", "1/4", "1")
// ---------------------------------------------------------------------------

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

/** i/den of an inch as reduced text, e.g. 72/64 → "1 1/8". */
export function inches(i: number, den: number): string {
  const whole = Math.floor(i / den);
  const rest = i % den;
  if (!rest) return String(whole);
  const g = gcd(rest, den);
  const frac = `${rest / g}/${den / g}`;
  return whole ? `${whole} ${frac}` : frac;
}

/** "4 15/32" → { n: 143, d: 32 }; null when it isn't a plain amount. */
export function parseInches(text: string): { n: number; d: number } | null {
  const t = text.trim().replace(/\s+/g, " ");
  let m = /^(\d+)$/.exec(t);
  if (m) return { n: Number(m[1]), d: 1 };
  m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(t);
  if (m) {
    const d = Number(m[3]);
    if (!d) return null;
    const n = Number(m[1] ?? 0) * d + Number(m[2]);
    const g = gcd(n, d) || 1;
    return { n: n / g, d: d / g };
  }
  m = /^(\d*)\.(\d+)$/.exec(t);
  if (m) {
    const d = 10 ** m[2].length;
    const n = Number(m[1] || 0) * d + Number(m[2]);
    const g = gcd(n, d) || 1;
    return { n: n / g, d: d / g };
  }
  return null;
}

const range = (from: number, to: number, den: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => inches(from + i, den));

// The same lists as ProshopSpeccy's editor (src/measurements/schema.ts) and
// its database check (private.normalize_fit_snapshot).
const HOLES = range(16, 80, 64);                   // 1/4 to 1 1/4 in 1/64
const GRIP_HOLES = ["7/8", "31/32", "1 1/32"];
const GRIP_SIZES = [...range(34, 56, 64), "29/32"];
const BRIDGES = range(2, 8, 16);                   // 1/8 to 1/2 in 1/16
const SLUGS = ["7/8", "1 1/8", "1 1/4", "1 3/8"];
const SPANS = range(64, 192, 32);                  // 2 to 6 in 1/32
const PITCHES = range(1, 64, 32);                  // 1/32 to 2 in 1/32

const INTERCHANGEABLE = ["IT", "JOPO", "Turbo", "Turbo NX"];

// ---------------------------------------------------------------------------
// Which numbers this sheet has
// ---------------------------------------------------------------------------

const SPAN_NAMES = [["full_span", "full span"], ["cut_to_cut", "cut to cut"], ["cut_to_outer", "cut to outer"]];

/** The numbers that can be changed on this sheet, top of the paper sheet to the bottom. */
export function editFields(s: Snapshot): EditField[] {
  const out: EditField[] = [];
  const grips = val(s, "finger_grips") === "grips";
  for (const f of ["middle", "ring"]) {
    const F = f === "middle" ? "Middle" : "Ring";
    if (grips) out.push({ key: `${f}_grip_size`, label: `${F} grip size`, kind: "length" });
    out.push({ key: `${f}_hole`, label: `${F} hole`, kind: "length" });
    out.push({ key: `${f}_lateral_pitch`, label: `${F} lateral pitch`, kind: "lateral" });
    out.push({ key: `${f}_fr_pitch`, label: `${F} fwd/rev pitch`, kind: "fr" });
  }
  out.push({ key: "bridge", label: "Bridge", kind: "length" });
  if (noThumb(s)) return out;
  for (const [mode, name] of SPAN_NAMES) {
    out.push({ key: `middle_${mode}`, label: `Middle ${name}`, kind: "length" });
    out.push({ key: `ring_${mode}`, label: `Ring ${name}`, kind: "length" });
  }
  if (!INTERCHANGEABLE.includes(val(s, "thumb_insert_type"))) {
    out.push({ key: "thumb_hole", label: "Thumb hole", kind: "length" });
    out.push({ key: "thumb_od", label: "Thumb slug size", kind: "length" });
  }
  out.push({ key: "thumb_lateral_pitch", label: "Thumb lateral pitch", kind: "lateral" });
  out.push({ key: "thumb_fr_pitch", label: "Thumb fwd/rev pitch", kind: "fr" });
  return out;
}

// ---------------------------------------------------------------------------
// Wheels
// ---------------------------------------------------------------------------

function withGripNumber(size: string): string {
  const p = parseInches(size);
  if (!p) return size;
  const num = gripNumber({ x: { entered: size, n: p.n, d: p.d } }, "x");
  return num ? `${size} (${num})` : size;
}

/**
 * Every value the field can take, top of the wheel first: bigger amounts on
 * top; for pitches, forward (or right) on top, 0 in the middle, reverse (or
 * left) at the bottom.
 */
export function wheelFor(field: EditField, s: Snapshot): WheelValue[] {
  if (field.kind === "lateral" || field.kind === "fr") {
    const [up, down] = field.kind === "fr" ? ["forward", "reverse"] : ["right", "left"];
    const arrow = (d: string) => ({ forward: "▲", reverse: "▼", right: "▶", left: "◀" })[d];
    const side = (d: string) => PITCHES.map((p) => ({ entered: p, dir: d, label: `${p} ${d} ${arrow(d)}` }));
    return [...side(up).reverse(), { entered: "0", dir: "none", label: "0" }, ...side(down)];
  }
  const k = field.key;
  const list = k.endsWith("_grip_size") ? GRIP_SIZES
    : k === "thumb_hole" ? HOLES
    : k.endsWith("_hole") ? (val(s, "finger_grips") === "grips" ? GRIP_HOLES : HOLES)
    : k === "bridge" ? BRIDGES
    : k === "thumb_od" ? SLUGS
    : SPANS;
  const label = k.endsWith("_grip_size") ? withGripNumber : (x: string) => x;
  return [...list].reverse().map((entered) => ({ entered, label: label(entered) }));
}

const sameAmount = (a: string, b: string) => {
  const p = parseInches(a), q = parseInches(b);
  return !!p && !!q && p.n * q.d === q.n * p.d;
};

/** Where the wheel starts: on the saved value, or (when blank or off the list) on a usual one. */
export function wheelStart(field: EditField, wheel: WheelValue[], s: Snapshot): number {
  const v = s[field.key];
  const entered = val(s, field.key);
  const d = v && typeof v === "object" ? v.dir || "none" : "none";
  if (entered) {
    const i = wheel.findIndex((w) => sameAmount(w.entered, entered) && (field.kind === "length" || w.entered === "0" || w.dir === d));
    if (i >= 0) return i;
  }
  const usual = field.kind !== "length" ? "0"
    : field.key.endsWith("_grip_size") ? "3/4"
    : field.key === "bridge" ? "1/4"
    : field.key === "thumb_od" ? "1 1/4"
    : field.key.endsWith("_hole") ? (wheel.length === 3 ? "31/32" : "1")
    : "4 1/2";
  const i = wheel.findIndex((w) => sameAmount(w.entered, usual));
  return i >= 0 ? i : Math.floor(wheel.length / 2);
}

/** How a saved value reads on the change screens; "—" when blank. */
export function currentLabel(field: EditField, s: Snapshot): string {
  const entered = val(s, field.key);
  if (!entered) return "—";
  if (field.kind === "length") return field.key.endsWith("_grip_size") ? withGripNumber(entered) : entered;
  const v = s[field.key];
  const d = v && typeof v === "object" ? v.dir || "" : "";
  const arrow = ({ forward: "▲", reverse: "▼", right: "▶", left: "◀" } as Record<string, string>)[d];
  return arrow ? `${entered} ${d} ${arrow}` : entered;
}

/** True when the wheel's value is what the sheet already says. */
export function unchanged(field: EditField, s: Snapshot, w: WheelValue): boolean {
  const entered = val(s, field.key);
  if (!entered) return false;
  if (!sameAmount(entered, w.entered)) return false;
  if (field.kind === "length" || w.entered === "0") return true;
  const v = s[field.key];
  return !!v && typeof v === "object" && (v.dir || "none") === w.dir;
}

/** The wheel as text: two values above, the picked one in brackets, two below. */
export function wheelText(wheel: WheelValue[], i: number): string {
  const line = (j: number) => (j >= 0 && j < wheel.length ? wheel[j].label : "");
  return [line(i - 2), line(i - 1), `[  ${wheel[i].label}  ]`, line(i + 1), line(i + 2)].join("\n");
}

/** Turns the wheel one stop; it stops at the ends. */
export function turn(i: number, g: "up" | "down", length: number): number {
  return Math.max(0, Math.min(length - 1, i + (g === "up" ? -1 : 1)));
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** The sheet with one number changed; the rest stays exactly as saved. */
export function applyChange(s: Snapshot, field: EditField, w: WheelValue): Snapshot {
  const p = parseInches(w.entered)!;
  const value: Stored = { entered: w.entered, n: p.n, d: p.d, ...(field.kind === "length" ? {} : { dir: w.dir || "none" }) };
  return { ...s, [field.key]: value };
}

/**
 * What save_fit_revision takes: the text as entered (and the direction) for
 * numbers, plain text as is; the database works out the fractions again
 * (same as snapshotToPayload in ProshopSpeccy).
 */
export function snapshotPayload(s: Snapshot): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s) as Array<[string, SnapValue]>) {
    if (v === undefined) continue;
    if (v == null || typeof v === "string") out[k] = v;
    else out[k] = v.dir !== undefined ? { entered: v.entered, dir: v.dir } : { entered: v.entered };
  }
  return out;
}

/** The note saved with the new revision, shown in ProshopSpeccy's history. */
export function changeNote(field: EditField, before: string, after: string): string {
  return `Changed on the glasses: ${field.label} ${before} → ${after}`;
}

/** The review screen: what it was, what it will be. */
export function reviewText(name: string, field: EditField, before: string, after: string): string {
  return [`${name.toUpperCase()} · ${field.label}`, "", `Was   ${before}`, `New   ${after}`, "",
    "Tap: save it  ·  Double: keep turning"].join("\n");
}

/** One row on the "change a number" list. */
export function fieldRow(field: EditField, s: Snapshot): string {
  return `${field.label}  ${currentLabel(field, s)}`;
}
