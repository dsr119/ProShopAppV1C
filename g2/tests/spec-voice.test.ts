import { test } from "node:test";
import assert from "node:assert/strict";
import { spokenAmount, spokenChange } from "../src/spec-voice.ts";
import type { Snapshot } from "../src/spec.ts";

// Made-up sheets, not real bowlers'.
const n = (entered: string, num: number, d: number, dir?: string) => ({ entered, n: num, d, ...(dir ? { dir } : {}) });
const SLUG: Snapshot = {
  hand: "right", thumb_mode: "fingertip", finger_grips: "grips", span_type: "cut_to_cut",
  middle_grip_size: n("25/32", 25, 32), middle_hole: n("31/32", 31, 32),
  middle_lateral_pitch: n("5/16", 5, 16, "left"), middle_fr_pitch: n("1/8", 1, 8, "reverse"),
  middle_cut_to_cut: n("4 15/32", 143, 32), thumb_insert_type: "Thumb Slug", thumb_od: n("1 1/4", 5, 4),
  thumb_hole: n("1", 1, 1), thumb_fr_pitch: n("5/16", 5, 16, "forward"),
};
const JOPO: Snapshot = { ...SLUG, thumb_insert_type: "JOPO", thumb_od: null, thumb_hole: null };

const pick = (words: string, s = SLUG, part: "fingers" | "span" | "thumb" = "thumb") => {
  const ch = spokenChange(words, s, part, part === "span" ? "cut_to_cut" : null);
  if (!ch) return null;
  if ("ask" in ch) return { ask: ch.ask };
  if ("open" in ch) return { key: ch.field.key, open: true };
  return { key: ch.field.key, entered: ch.value.entered, dir: ch.value.dir };
};

test("hears fractions the ways Deepgram writes them", () => {
  assert.equal(spokenAmount("change it to 31, 30 seconds"), "31/32");
  assert.equal(spokenAmount("thirty one thirty seconds"), "31/32");
  assert.equal(spokenAmount("thirty-one thirty-seconds"), "31/32");
  assert.equal(spokenAmount("31 32nds"), "31/32");
  assert.equal(spokenAmount("31/32."), "31/32");
  assert.equal(spokenAmount("four and fifteen thirty seconds"), "4 15/32");
  assert.equal(spokenAmount("4 15/32"), "4 15/32");
  assert.equal(spokenAmount("five sixteenths"), "5/16");
  assert.equal(spokenAmount("5 16ths"), "5/16");
  assert.equal(spokenAmount("forty seven sixty fourths"), "47/64");
  assert.equal(spokenAmount("47 64ths"), "47/64");
  assert.equal(spokenAmount("three eighths"), "3/8");
  assert.equal(spokenAmount("a quarter"), "1/4");
  assert.equal(spokenAmount("four and a half"), "4 1/2");
  assert.equal(spokenAmount("one and one eighth"), "1 1/8");
  assert.equal(spokenAmount("2 16ths"), "1/8");
  assert.equal(spokenAmount("4.5"), "4 1/2");
  assert.equal(spokenAmount("zero"), "0");
  assert.equal(spokenAmount("one inch"), "1");
  assert.equal(spokenAmount("4 15"), "?");
  assert.equal(spokenAmount("thirty seconds"), "?");
  assert.equal(spokenAmount("change the thumb hole"), null);
});

test("a change goes to the sheet that's open, using the part on screen", () => {
  assert.deepEqual(pick("Change her thumb hole size to 31, 30 seconds."), { key: "thumb_hole", entered: "31/32", dir: undefined });
  assert.deepEqual(pick("change the hole to 1 1/32"), { key: "thumb_hole", entered: "1 1/32", dir: undefined });
  assert.deepEqual(pick("set the slug to one and one eighth"), { key: "thumb_od", entered: "1 1/8", dir: undefined });
  assert.deepEqual(pick("middle span cut to cut four and a half", SLUG, "fingers"), { key: "middle_cut_to_cut", entered: "4 1/2", dir: undefined });
  assert.deepEqual(pick("change the middle span to 4 17/32", SLUG, "span"), { key: "middle_cut_to_cut", entered: "4 17/32", dir: undefined });
  assert.deepEqual(pick("ring full span 5 3/16", SLUG, "fingers"), { key: "ring_full_span", entered: "5 3/16", dir: undefined });
  assert.deepEqual(pick("middle grip size 47 64ths", SLUG, "fingers"), { key: "middle_grip_size", entered: "47/64", dir: undefined });
  assert.deepEqual(pick("change the bridge to three sixteenths", SLUG, "fingers"), { key: "bridge", entered: "3/16", dir: undefined });
});

test("pitches take the direction said, or keep the sheet's", () => {
  assert.deepEqual(pick("middle lateral pitch 3/8 right", SLUG, "fingers"), { key: "middle_lateral_pitch", entered: "3/8", dir: "right" });
  assert.deepEqual(pick("middle lateral to three eighths", SLUG, "fingers"), { key: "middle_lateral_pitch", entered: "3/8", dir: "left" });
  assert.deepEqual(pick("ring pitch 1/4 reverse", SLUG, "fingers"), { key: "ring_fr_pitch", entered: "1/4", dir: "reverse" });
  assert.deepEqual(pick("change the forward pitch to 3/8"), { key: "thumb_fr_pitch", entered: "3/8", dir: "forward" });
  assert.deepEqual(pick("thumb lateral to zero"), { key: "thumb_lateral_pitch", entered: "0", dir: "none" });
  assert.ok("ask" in pick("ring lateral to 1/4", SLUG, "fingers")!);   // nothing saved, nothing said: which way?
});

test("asks instead of guessing", () => {
  assert.match(pick("change the hole to 31/32", SLUG, "fingers")!.ask!, /middle, ring or thumb/);
  assert.match(pick("change the span to 4 1/2", SLUG, "span")!.ask!, /Middle or ring/);
  assert.match(pick("thumb hole to 31/33")!.ask!, /isn't a thumb hole/);
  assert.match(pick("thumb hole to 4 15")!.ask!, /didn't catch/);
  assert.match(pick("change a spec please")!.ask!, /Which number/);
  // A JOPO insert has no thumb hole in ProshopSpeccy (its database refuses one).
  assert.match(pick("Change her thumb hole size to 31, 30 seconds.", JOPO)!.ask!, /JOPO insert/);
});

test("a number with no amount opens its wheel; other words go to EDITH", () => {
  assert.deepEqual(pick("change the thumb hole"), { key: "thumb_hole", open: true });
  assert.equal(pick("what's the weather tomorrow"), null);
  assert.equal(pick("add plug the thumb to my to-dos"), null);
  assert.equal(pick("make a work order for 3 balls"), null);
  assert.equal(pick("make a work order to plug the thumb hole"), null);
  assert.equal(pick("what's her thumb hole"), null);
  assert.equal(pick("make the middle finger feel better"), null);
});
