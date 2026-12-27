import { test } from "node:test";
import assert from "node:assert/strict";
import { HeadDetector, gravity, type HeadEvent, type HeadSense } from "../src/head.ts";

// A made-up head: key poses (ms, pitch°, roll°), moved between smoothly,
// sampled at `hz` with a little sensor noise. `bob` adds a walking jolt
// (|v| swings) and `jiggle` small pitch wobble (chewing, typing).
function trace(keys: [number, number, number][], hz: number, o: { noise?: number; bob?: number; jiggle?: number; seed?: number } = {}) {
  let seed = o.seed ?? 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const out: { x: number; y: number; z: number; t: number }[] = [];
  const end = keys.at(-1)![0];
  for (let t = 0; t <= end; t += 1000 / hz) {
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
    const [t0, p0, r0] = keys[i], [t1, p1, r1] = keys[Math.min(i + 1, keys.length - 1)];
    const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
    const e = (1 - Math.cos(Math.PI * f)) / 2;
    const n = o.noise ?? 0.6;
    const wob = o.jiggle ? o.jiggle * Math.sin(t / 90) : 0;
    const g = gravity(p0 + (p1 - p0) * e + rnd() * n * 2 + wob, r0 + (r1 - r0) * e + rnd() * n * 2);
    const m = 1 + (o.bob ? o.bob * Math.sin(t / 80) : 0) + rnd() * 0.02;
    out.push({ x: g.x * m, y: g.y * m, z: g.z * m, t: Math.round(t) });
  }
  return out;
}

function run(samples: ReturnType<typeof trace>, sense: HeadSense = "normal", flip = false): HeadEvent[] {
  const d = new HeadDetector({ sense, flip });
  return samples.map((s) => d.feed(s)).filter((e): e is HeadEvent => !!e);
}

// Poses: still for 1.5 s, then the move.
const still: [number, number, number][] = [[0, 0, 0], [1500, 0, 0]];
const NOD: [number, number, number][] = [...still, [1750, -16, 1], [2000, 0, 0], [2250, -15, 0], [2500, 0, 0], [3500, 0, 0]];
const DIP: [number, number, number][] = [...still, [1800, -16, 0], [2100, 0, 0], [4000, 0, 0]];
const TILT: [number, number, number][] = [...still, [1900, 2, 24], [2400, 0, 0], [3500, 0, 0]];
const TILT_LEFT: [number, number, number][] = [...still, [1900, -2, -24], [2400, 0, 0], [3500, 0, 0]];
const LOOKUP: [number, number, number][] = [...still, [1800, 20, 0], [3500, 20, 0]];

for (const hz of [10, 5]) {
  test(`${hz} Hz: a nod (two dips), a tilt either way, a look up`, () => {
    assert.deepEqual(run(trace(NOD, hz)), ["nod"]);
    assert.deepEqual(run(trace(TILT, hz)), ["tilt"]);
    assert.deepEqual(run(trace(TILT_LEFT, hz)), ["tilt"]);
    assert.deepEqual(run(trace(LOOKUP, hz)), ["lookup"]);
  });

  test(`${hz} Hz: things that must not fire`, () => {
    // One dip is just a glance at the hands.
    assert.deepEqual(run(trace(DIP, hz)), []);
    // Walking: the head bobs and |v| swings.
    assert.deepEqual(run(trace([[0, 0, 0], [8000, 0, 0]], hz, { bob: 0.35, jiggle: 3 })), []);
    // Looking down at the phone, reading, then back up.
    assert.deepEqual(run(trace([...still, [2200, -32, 0], [9000, -32, 0], [9800, 0, 0], [14000, 0, 0]], hz)), []);
    // ...even when the phone is read for a long time (it becomes the rest), then back to level.
    assert.deepEqual(run(trace([...still, [2200, -32, 0], [16000, -32, 0], [16800, 0, 0], [20000, 0, 0]], hz)), []);
    // Typing: head down, small wobble.
    assert.deepEqual(run(trace([...still, [2200, -25, 0], [9000, -25, 0]], hz, { jiggle: 2.5 })), []);
    // Chewing: small quick pitch wobble.
    assert.deepEqual(run(trace([[0, 0, 0], [8000, 0, 0]], hz, { jiggle: 3.5 })), []);
    // A slow lean back (over 3 s) isn't a look up... it settles as the new rest.
    assert.deepEqual(run(trace([...still, [6000, 8, 0], [9000, 8, 0]], hz)), []);
  });
}

test("a nod only counts from a still head", () => {
  // Walking straight into the dips: no.
  const walking = trace([[0, 0, 0], [1500, 0, 0], [1750, -16, 0], [2000, 0, 0], [2250, -15, 0], [2500, 0, 0], [3500, 0, 0]], 10, { bob: 0.4 });
  assert.deepEqual(run(walking), []);
});

test("sensitivity and flip", () => {
  const small: [number, number, number][] = [...still, [1750, -9, 0], [2000, 0, 0], [2250, -9, 0], [2500, 0, 0], [3500, 0, 0]];
  assert.deepEqual(run(trace(small, 10), "normal"), []);
  assert.deepEqual(run(trace(small, 10), "easy"), ["nod"]);
  const deep: [number, number, number][] = [...still, [1750, -21, 0], [2000, 0, 0], [2250, -20, 0], [2500, 0, 0], [3500, 0, 0]];
  assert.deepEqual(run(trace(deep, 10), "firm"), ["nod"]);
  // Glasses whose signs are the other way: a look up reads as looking down unless flipped.
  const upsideDown = trace([...still, [1800, -20, 0], [3500, -20, 0]], 10);
  assert.deepEqual(run(upsideDown, "normal", true), ["lookup"]);
});

test("a missing axis means 0", () => {
  const d = new HeadDetector();
  assert.equal(d.feed({ z: 1, t: 0 }), null);
  assert.equal(Math.round(d.pitch), 0);
});
