import { test } from "node:test";
import assert from "node:assert/strict";
import { Painter, painted } from "../src/paint.ts";

// A fake glasses bridge: each call takes `ms`, one at a time, and is logged.
function fakeHost(opts: { pageResult?: unknown[]; ms?: number } = {}) {
  const log: string[] = [];
  let inFlight = 0, maxInFlight = 0;
  const results = [...(opts.pageResult ?? [])];
  const run = async (what: string, r: unknown) => {
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    log.push(what);
    await new Promise((res) => setTimeout(res, opts.ms ?? 2));
    inFlight--;
    return r;
  };
  const raw = {
    rebuildPageContainer: (x: { name?: string }) => run(`page:${x.name}`, results.length ? results.shift() : true),
    textContainerUpgrade: (x: { containerID: number; content: string; textColor?: number }) =>
      run(`text:${x.containerID}:${x.content}${x.textColor !== undefined ? `:c${x.textColor}` : ""}`, true),
    updateImageRawData: (x: { containerID: number; imageData: string }) => run(`image:${x.containerID}:${x.imageData}`, "success"),
    getLocalStorage: async (k: string) => `stored ${k}`,
  };
  return { raw, log, max: () => maxInFlight };
}

test("one call at a time, page then texts then images", async () => {
  const h = fakeHost();
  const p = new Painter(h.raw as never, { warn: () => {} });
  const a = p.image({ containerID: 10, imageData: "A" });
  const b = p.text({ containerID: 1, content: "one" });
  const c = p.text({ containerID: 2, content: "two" });
  await Promise.all([a, b, c]);
  assert.equal(h.max(), 1);
  // The image was first in line, so it went first; then the texts.
  assert.deepEqual(h.log, ["image:10:A", "text:1:one", "text:2:two"]);
  h.log.length = 0;
  // While one call is in flight, the waiting ones are sorted: page, texts, images.
  const busy = p.text({ containerID: 1, content: "busy" });
  const i = p.image({ containerID: 11, imageData: "B" });
  const t = p.text({ containerID: 2, content: "later" });
  await Promise.all([busy, i, t]);
  assert.deepEqual(h.log, ["text:1:busy", "text:2:later", "image:11:B"]);
});

test("a newer text for the same box replaces the waiting one; colour is kept", async () => {
  const h = fakeHost();
  const p = new Painter(h.raw as never, { warn: () => {} });
  const first = p.text({ containerID: 9, content: "in flight" });
  const a = p.text({ containerID: 1, content: "old", textColor: 2 });
  const b = p.text({ containerID: 1, content: "new" });
  assert.deepEqual(await Promise.all([first, a, b]), [true, true, true]);
  assert.deepEqual(h.log, ["text:9:in flight", "text:1:new:c2"]);
});

test("a new page drops what was waiting; a dropped image is superseded", async () => {
  const h = fakeHost();
  const p = new Painter(h.raw as never, { warn: () => {} });
  const first = p.text({ containerID: 9, content: "in flight" });
  const t = p.text({ containerID: 1, content: "stale" });
  const i = p.image({ containerID: 10, imageData: "stale" });
  const pg1 = p.rebuild({ name: "one" });
  const pg2 = p.rebuild({ name: "two" });
  const after = p.text({ containerID: 1, content: "fresh" });
  const res = await Promise.all([first, t, i, pg1, pg2, after]);
  assert.equal(res[2], "superseded");
  assert.equal(res[1], true);
  assert.equal(res[3], true);
  assert.deepEqual(h.log, ["text:9:in flight", "page:two", "text:1:fresh"]);
  assert.equal(p.stats.dropped, 3);
  assert.equal(p.stats.calls, 3);
});

test("a newer image for the same box supersedes the waiting one", async () => {
  const h = fakeHost();
  const p = new Painter(h.raw as never, { warn: () => {} });
  const first = p.text({ containerID: 9, content: "x" });
  const a = p.image({ containerID: 10, imageData: "A" });
  const b = p.image({ containerID: 10, imageData: "B" });
  assert.deepEqual(await Promise.all([first, a, b]), [true, "superseded", "success"]);
  assert.deepEqual(h.log, ["text:9:x", "image:10:B"]);
});

test("a refused page is tried once more, then a warning", async () => {
  const warned: string[] = [];
  const h = fakeHost({ pageResult: [false, true, false, false] });
  const p = new Painter(h.raw as never, { warn: (m) => warned.push(m) });
  assert.equal(await p.rebuild({ name: "a" }), true);
  assert.deepEqual(warned, []);
  assert.equal(await p.rebuild({ name: "b" }), false);
  assert.equal(warned.length, 1);
  assert.deepEqual(h.log, ["page:a", "page:a", "page:b", "page:b"]);
});

test("commit tracking: a page counts as on the glasses once drawn", async () => {
  const h = fakeHost({ ms: 5 });
  const commits: number[] = [];
  const p = new Painter(h.raw as never, { warn: () => {}, onCommit: (g) => commits.push(g) });
  const a = p.rebuild({ name: "a" });
  assert.equal(p.pageOn(), false);
  await a;
  assert.equal(p.pageOn(), true);
  const b = p.rebuild({ name: "b" });
  const c = p.rebuild({ name: "c" });
  assert.equal(p.pageOn(), false);
  await Promise.all([b, c]);
  assert.equal(p.pageOn(), true);
  assert.deepEqual(commits, [1, 2, 3]);   // b was already on its way when c came
  await p.idle();
  assert.equal(p.settled(), true);
});

test("painted() wraps only the drawing calls and keeps stats", async () => {
  const h = fakeHost();
  const { bridge, painter } = painted(h.raw);
  assert.equal(await bridge.getLocalStorage("x"), "stored x");
  await bridge.textContainerUpgrade({ containerID: 1, content: "hi" });
  await bridge.rebuildPageContainer({ name: "p" } as never);
  assert.equal(painter.stats.calls, 2);
  assert.equal(painter.stats.pages, 1);
  assert.ok(painter.stats.ms > 0);
});

test("a call that never answers doesn't freeze the glasses, and its page isn't counted as drawn", async () => {
  const log: string[] = [];
  let late: (v: boolean) => void = () => {};
  const raw = {
    rebuildPageContainer: (x: { name: string }) => { log.push(x.name); return x.name === "lost" ? new Promise((r) => { late = r; }) : Promise.resolve(true); },
    textContainerUpgrade: async () => { log.push("text"); return true; },
    updateImageRawData: async () => "success",
  };
  const p = new Painter(raw as never, { warn: () => {}, timeoutMs: 20 });
  const lost = p.rebuild({ name: "lost" });
  assert.equal(p.pageOn(), false);
  assert.equal(await lost, false);
  assert.equal(p.pageOn(), false);          // a press can't act on it
  await p.text({ containerID: 1, content: "still drawing" });
  late(true);                               // it did arrive, just late
  await new Promise((r) => setTimeout(r, 1));
  assert.equal(p.pageOn(), true);
  await p.rebuild({ name: "next" });
  assert.deepEqual(log, ["lost", "text", "next"]);
});

test("a refused page isn't counted as drawn", async () => {
  const h = fakeHost({ pageResult: [false, false] });
  const p = new Painter(h.raw as never, { warn: () => {} });
  await p.rebuild({ name: "bad" });
  assert.equal(p.pageOn(), false);
  await p.rebuild({ name: "good" });
  assert.equal(p.pageOn(), true);
});
