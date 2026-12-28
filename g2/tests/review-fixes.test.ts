import { test } from "node:test";
import assert from "node:assert/strict";
import { sendPlan } from "../src/confirm.ts";
import { capRows } from "../src/shop.ts";
import { HeadDetector, gravity } from "../src/head.ts";

test("a request dressed as a question waits for the press", () => {
  for (const words of [
    "Any way you can let Mike know his ball is ready?", "Is there any way to get Mike in at 5 tomorrow?",
    "Any chance you could check off the Storm order?", "Are you able to forward that to Joe?",
    "Is Mike's order in? Cross it off.", "Do you see the Storm order? Take it off the list",
  ]) {
    assert.equal(sendPlan(words), "press", words);
    assert.equal(sendPlan(words, { handsFree: true }), 3, words);
  }
});

test("plain questions still go at once", () => {
  for (const words of [
    "Do I have any appointments today?", "Who's coming in at 5 p.m. tomorrow?", "Are we open tomorrow?", "How many tickets are open?",
    "How long does it take?", "What's next? Is it Mike?", "What's the weather?",
  ]) assert.equal(sendPlan(words), "now", words);
});

test("a list never has more than 20 rows, and the last says how many are left", () => {
  const label = (n: number) => `row ${n}`;
  assert.equal(capRows(Array.from({ length: 20 }, (_, i) => i), label).rows.length, 20);
  const { shown, rows } = capRows(Array.from({ length: 25 }, (_, i) => i), label);
  assert.equal(rows.length, 20);
  assert.equal(rows[19], "…6 more");
  assert.equal(shown.length, 19);           // a press on "…6 more" opens nothing
});

test("starting while looking down: looking level isn't looking up; a minute in a new pose makes it the usual", () => {
  const d = new HeadDetector();
  let t = 0;
  const hold = (pitch: number, ms: number) => { const out = []; for (const end = t + ms; t < end; t += 100) { const e = d.feed({ ...gravity(pitch, 0), t }); if (e) out.push(e); } return out; };
  hold(-25, 3000);
  assert.deepEqual(hold(0, 1500), []);
  hold(-25, 90000);                         // that's how he sits now
  assert.deepEqual(hold(0, 1500), ["lookup"]);
});
