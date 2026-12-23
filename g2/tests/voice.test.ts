import { test } from "node:test";
import assert from "node:assert/strict";
import { firstThatHears, routes, sortCodes, type RouteState } from "../src/voice.ts";

const s = (o: Partial<RouteState> = {}): RouteState => ({ mac: true, shop: true, macDownUntil: 0, talkingTo: null, ...o });

test("the Mac first, the shop as fallback, only what's set up", () => {
  assert.deepEqual(routes(s()), ["mac", "shop"]);
  assert.deepEqual(routes(s({ shop: false })), ["mac"]);
  assert.deepEqual(routes(s({ mac: false })), ["shop"]);
  assert.deepEqual(routes(s({ mac: false, shop: false })), []);
});

test("a Mac that just didn't answer goes last for a while", () => {
  assert.deepEqual(routes(s({ macDownUntil: 100 }), 50), ["shop", "mac"]);
  assert.deepEqual(routes(s({ macDownUntil: 100 }), 150), ["mac", "shop"]);
});

test("an answer to a question goes to whoever asked it", () => {
  assert.deepEqual(routes(s({ talkingTo: "shop" })), ["shop"]);
  assert.deepEqual(routes(s({ talkingTo: "mac", macDownUntil: Infinity })), ["mac"]);
});

test("falls back when the first can't hear, and says why when none can", async () => {
  const failed: string[] = [];
  const r = await firstThatHears(["mac", "shop"], async (x) => { if (x === "mac") throw new Error("off"); return "hi"; }, (x) => failed.push(x));
  assert.deepEqual([r, failed], [{ route: "shop", out: "hi" }, ["mac"]]);
  await assert.rejects(firstThatHears(["mac"], async () => { throw new Error("off"); }), /off/);
  await assert.rejects(firstThatHears([], async () => 1), /glasses code/);
});

test("a glasses code in the password box moves to its own box", () => {
  const code = "0123456789abcdef".repeat(3);
  assert.deepEqual(sortCodes("", code), { code, password: "" });
  assert.deepEqual(sortCodes("other", code), { code: "other", password: "" });
  assert.deepEqual(sortCodes(code, "a-20-char-password-x"), { code, password: "a-20-char-password-x" });
});
