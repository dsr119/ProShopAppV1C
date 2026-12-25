import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChange, changeNote, currentLabel, editFields, inches, parseInches, snapshotPayload, turn, unchanged, wheelFor,
  wheelStart, wheelText } from "../src/spec-edit.ts";
import type { Snapshot } from "../src/spec.ts";

// Made-up sheet, not a real bowler's.
const n = (entered: string, num: number, d: number, dir?: string) => ({ entered, n: num, d, ...(dir ? { dir } : {}) });
const SHEET: Snapshot = {
  hand: "right", thumb_mode: "fingertip", finger_grips: "grips", grip_type: "vaccu", fitting_notes: "Test only",
  middle_grip_size: n("25/32", 25, 32), middle_hole: n("31/32", 31, 32),
  middle_lateral_pitch: n("5/16", 5, 16, "left"), middle_fr_pitch: n("1/8", 1, 8, "reverse"),
  bridge: n("1/4", 1, 4), span_type: "cut_to_cut", middle_cut_to_cut: n("4 15/32", 143, 32), ring_cut_to_cut: null,
  thumb_insert_type: "Thumb Slug", thumb_od: n("1 1/4", 5, 4),
};
const field = (key: string) => editFields(SHEET).find((f) => f.key === key)!;

test("writes and reads fractions like ProshopSpeccy", () => {
  assert.equal(inches(143, 32), "4 15/32");
  assert.equal(inches(16, 64), "1/4");
  assert.equal(inches(64, 64), "1");
  assert.deepEqual(parseInches("4 15/32"), { n: 143, d: 32 });
  assert.deepEqual(parseInches("4.5"), { n: 9, d: 2 });
  assert.equal(parseInches("abc"), null);
});

test("lists the numbers this sheet has, in sheet order", () => {
  const keys = editFields(SHEET).map((f) => f.key);
  assert.equal(keys[0], "middle_grip_size");
  assert.ok(keys.includes("ring_full_span") && keys.includes("thumb_hole"));
  // No grips: no grip sizes. No thumb: no spans or thumb.
  const plain = editFields({ ...SHEET, finger_grips: "no_grips", thumb_mode: "no_thumb" }).map((f) => f.key);
  assert.ok(!plain.some((k) => k.includes("grip_size") || k.includes("span") || k.startsWith("thumb")));
  // An interchangeable thumb insert has no hole or slug size.
  const it = editFields({ ...SHEET, thumb_insert_type: "IT" }).map((f) => f.key);
  assert.ok(!it.includes("thumb_hole") && !it.includes("thumb_od") && it.includes("thumb_fr_pitch"));
});

test("wheels hold the same values as ProshopSpeccy", () => {
  const span = wheelFor(field("middle_cut_to_cut"), SHEET);
  assert.equal(span.length, 129);
  assert.equal(span[0].entered, "6");
  assert.equal(span[span.length - 1].entered, "2");
  assert.deepEqual(wheelFor(field("middle_hole"), SHEET).map((w) => w.entered), ["1 1/32", "31/32", "7/8"]);
  assert.equal(wheelFor(field("middle_hole"), { ...SHEET, finger_grips: "no_grips" }).length, 65);
  assert.equal(wheelFor(field("bridge"), SHEET).length, 7);
  const grip = wheelFor(field("middle_grip_size"), SHEET);
  assert.ok(grip.some((w) => w.label === "25/32 (7)"));
  const lat = wheelFor(field("middle_lateral_pitch"), SHEET);
  assert.equal(lat.length, 129);
  assert.deepEqual(lat[64], { entered: "0", dir: "none", label: "0" });
  assert.equal(lat[0].dir, "right");
  assert.equal(lat[128].label, "2 left ◀");
});

test("the wheel starts on the saved value, or a usual one when blank", () => {
  const f = field("middle_cut_to_cut");
  const w = wheelFor(f, SHEET);
  assert.equal(w[wheelStart(f, w, SHEET)].entered, "4 15/32");
  const blank = field("ring_cut_to_cut");
  assert.equal(w[wheelStart(blank, w, SHEET)].entered, "4 1/2");
  const p = field("middle_lateral_pitch");
  const pw = wheelFor(p, SHEET);
  assert.deepEqual(pw[wheelStart(p, pw, SHEET)], { entered: "5/16", dir: "left", label: "5/16 left ◀" });
});

test("turning: up is bigger, stops at the ends, shows neighbours", () => {
  assert.equal(turn(5, "up", 10), 4);
  assert.equal(turn(0, "up", 10), 0);
  assert.equal(turn(9, "down", 10), 9);
  const w = wheelFor(field("bridge"), SHEET);
  assert.equal(wheelText(w, 0).split("\n").length, 5);
  assert.match(wheelText(w, 4), /\[  1\/4  \]/);
});

test("old and new read clearly; same value is caught", () => {
  assert.equal(currentLabel(field("middle_fr_pitch"), SHEET), "1/8 reverse ▼");
  assert.equal(currentLabel(field("ring_cut_to_cut"), SHEET), "—");
  assert.equal(currentLabel(field("middle_grip_size"), SHEET), "25/32 (7)");
  const f = field("middle_cut_to_cut");
  assert.ok(unchanged(f, SHEET, { entered: "4 15/32", label: "" }));
  assert.ok(!unchanged(f, SHEET, { entered: "4 1/2", label: "" }));
  const p = field("middle_lateral_pitch");
  assert.ok(!unchanged(p, SHEET, { entered: "5/16", dir: "right", label: "" }));
});

test("a change touches only its field, and the payload matches save_fit_revision", () => {
  const changed = applyChange(SHEET, field("middle_cut_to_cut"), { entered: "4 1/2", label: "4 1/2" });
  assert.deepEqual(changed.middle_cut_to_cut, { entered: "4 1/2", n: 9, d: 2 });
  const zero = applyChange(SHEET, field("middle_lateral_pitch"), { entered: "0", dir: "none", label: "0" });
  assert.deepEqual(zero.middle_lateral_pitch, { entered: "0", n: 0, d: 1, dir: "none" });
  const p = snapshotPayload(changed);
  assert.deepEqual(p.middle_cut_to_cut, { entered: "4 1/2" });
  assert.deepEqual(p.middle_lateral_pitch, { entered: "5/16", dir: "left" });
  assert.equal(p.fitting_notes, "Test only");
  assert.equal(p.ring_cut_to_cut, null);
  for (const k of Object.keys(SHEET)) if (k !== "middle_cut_to_cut") assert.deepEqual(p[k], snapshotPayload(SHEET)[k]);
  assert.equal(changeNote(field("middle_cut_to_cut"), "4 15/32", "4 1/2"), "Changed on the glasses: Middle cut to cut 4 15/32 → 4 1/2");
});
