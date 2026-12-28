import { test } from "node:test";
import assert from "node:assert/strict";
import { CIRCLE_X, hubGrid, hubMarker, imageApps, selInImage, spacer } from "../src/hub.ts";
import { SwipeGate, GATE_WHEEL } from "../src/gate.ts";
import { nowLine, staleFeeds, type Feed } from "../src/now.ts";

// Widths as the G2 font has them (checked with @evenrealities/pretext): ▶ ◀ and U+3000 are 20 px, a space 5.
const px = (s: string) => [...s].reduce((w, ch) => w + (ch === " " ? 5 : 20), 0);

test("the marker puts ▶ ◀ on each side of the picked circle, on its row's line", () => {
  for (let sel = 0; sel < 8; sel++) {
    const lines = hubMarker(sel).split("\n");
    assert.equal(lines.length, 4);
    const row = sel < 4 ? 0 : 3;
    lines.forEach((l, i) => assert.equal(!!l, i === row, `sel ${sel} line ${i}`));
    const line = lines[row];
    const x = CIRCLE_X[sel % 4];
    const leftEnd = 4 + px(line.slice(0, line.indexOf("▶"))) + 20;
    const rightStart = 4 + px(line.slice(0, line.indexOf("◀")));
    assert.ok(leftEnd <= x - 20 - 2 && leftEnd >= x - 20 - 12, `sel ${sel}: ▶ ends at ${leftEnd}`);
    assert.ok(rightStart >= x + 20 + 2 && rightStart <= x + 20 + 12, `sel ${sel}: ◀ starts at ${rightStart}`);
  }
  assert.equal(px(spacer(47)), 45);
});

test("each icon image holds circles 1-2 / 3-4 of both rows", () => {
  const apps = hubGrid({ shop: "", shopToday: null, work: "", workMine: null, todosOpen: 0, hasEdith: true });
  assert.deepEqual(imageApps(apps, 0).map((a) => a.id), ["shop", "work", "edith", "texts"]);
  assert.deepEqual(imageApps(apps, 1).map((a) => a.id), ["todo", "spec", "email", "alerts"]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((s) => [selInImage(s, 0), selInImage(s, 1)]),
    [[0, -1], [1, -1], [-1, 0], [-1, 1], [2, -1], [3, -1], [-1, 2], [-1, 3]]);
});

test("swipe gate: a long swipe moves once; the other way acts at once", () => {
  const g = new SwipeGate();
  assert.equal(g.accept("down", 0), true);
  assert.equal(g.accept("down", 60), false);    // the same swipe's extra events
  assert.equal(g.accept("down", 150), false);
  assert.equal(g.accept("up", 180), true);      // the other way
  assert.equal(g.accept("up", 500), true);      // after a 200 ms quiet gap: a new swipe
  // A swipe held on: at most 700 ms, then it moves again.
  const h = new SwipeGate();
  const acted = [0, 100, 200, 300, 400, 500, 600, 700, 800].filter((t) => h.accept("down", t));
  assert.deepEqual(acted, [0, 700]);
  // The number wheel lets a long swipe run.
  const w = new SwipeGate();
  assert.deepEqual([0, 50, 120, 240, 320].filter((t) => w.accept("down", t, GATE_WHEEL)), [0, 120, 240]);
});

test("the NOW line: the top alert, else honest about what's offline", () => {
  const now = Date.parse("2026-12-27T19:30:00Z");
  const ok = (name: string, everyMs = 30000): Feed => ({ name, setUp: true, okAt: now - 20000, failedAt: null, everyMs });
  assert.equal(nowLine({ top: "Shop · Mike: is my ball done?", count: 3, feeds: [], now }), "NOW (3) · Shop · Mike: is my ball done?");
  assert.equal(nowLine({ count: 0, feeds: [ok("Texts"), ok("Email", 300000)], now }), "All clear");
  const texts: Feed = { name: "Texts", setUp: true, okAt: now - 600000, failedAt: Date.parse("2026-12-27T19:10:00Z"), everyMs: 15000 };
  assert.equal(nowLine({ count: 0, feeds: [ok("Shop"), texts], now }), "Texts offline since 2:10p");
  // Not set up doesn't count; an email feed loaded 6 minutes ago (it loads every 5) is still fresh.
  assert.equal(staleFeeds([{ ...texts, setUp: false }, { ...ok("Email", 300000), okAt: now - 360000 }], now).length, 0);
  assert.equal(nowLine({ count: 0, feeds: [{ name: "Mac", setUp: true, okAt: null, failedAt: null, everyMs: 300000 }], now }), "Mac: not loaded yet");
});
