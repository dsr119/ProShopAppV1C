import { test } from "node:test";
import assert from "node:assert/strict";
import { Ticker, countdownBar, levelBar, pcmLevel, thinkingDots } from "../src/motion.ts";

const tone = (amp: number, n = 1600) => {
  const b = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    const v = Math.round(amp * 32767 * Math.sin(i / 3)) & 0xffff;
    b[2 * i] = v & 0xff; b[2 * i + 1] = v >> 8;
  }
  return b;
};

test("mic level: silence is 0, speech fills the bar", () => {
  assert.equal(pcmLevel(new Uint8Array(3200)), 0);
  assert.ok(pcmLevel(tone(0.3)) > 0.8);
  assert.ok(pcmLevel(tone(0.01)) < 0.5 && pcmLevel(tone(0.01)) > 0.1);
});

test("the level bar: newest on the right, padded with the lowest block", () => {
  assert.equal(levelBar([1, 0.5, 0]), "▁▁▁▁▁▁▁▁▁▇▄▁");
  assert.equal(levelBar(Array(20).fill(1)).length, 12);
});

test("thinking dots run and show seconds after 5 s", () => {
  assert.equal(thinkingDots(0, 1000), "● ○ ○");
  assert.equal(thinkingDots(1, 1000), "○ ● ○");
  assert.equal(thinkingDots(5, 6200), "○ ○ ●  6s");
});

test("the countdown bar shrinks to nothing", () => {
  assert.equal(countdownBar(3000, 3000), "━━━━━━━━━━━━");
  assert.equal(countdownBar(1500, 3000), "━━━━━━──────");
  assert.equal(countdownBar(0, 3000), "────────────");
});

test("one ticker: a new mode replaces the old, stop leaves no timer running", async () => {
  const t = new Ticker();
  const seen: string[] = [];
  t.start("listen", 10, (x) => seen.push(`l${x.tick}`));
  t.start("listen", 10, () => seen.push("again"));   // same mode: keeps the running one
  await new Promise((r) => setTimeout(r, 35));
  t.start("think", 10, (x) => seen.push(`t${x.tick}`));
  assert.equal(Ticker.live, 1);
  await new Promise((r) => setTimeout(r, 25));
  t.stop();
  t.stop();
  assert.equal(Ticker.live, 0);
  assert.ok(seen.includes("l1") && seen.includes("t1") && !seen.includes("again"));
  const n = seen.length;
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(seen.length, n);
});
