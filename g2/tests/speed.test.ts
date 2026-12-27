// The speed work (2026-12-27): what goes without a press, hands-free hearing
// sooner, the phone voice remembering a failure, turn ids and timing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sendPlan, COUNTDOWN_S } from "../src/confirm.ts";
import { EarlyHearing, PhraseCatcher } from "../src/listen.ts";
import { Voice } from "../src/speak.ts";
import { newTurnId, TurnClock } from "../src/turns.ts";

// ---------- sendPlan ----------

const NOW = [
  "Do I have any appointments today?",
  "What time is that appointment at?",
  "What's on my to-do list?",
  "What emails came in?",
  "Do I have any texts?",
  "Do I have any new messages?",
  "Who's coming in at 3?",
  "When is Mike's order coming in?",
  "Where is the Valley shop's drill sheet?",
  "Which appointments are open Thursday?",
  "How many work orders are open?",
  "Is Mike's ball done?",
  "Are there any openings tomorrow?",
  "Any appointments tomorrow?",
  "Does Kayla have an appointment this week?",
  "Did Mike pick up his ball?",
  "What's the status of Jared's order?",
  "Um, what's on today?",
  "What's the weather?",
];
const PRESS = [
  "Can you add a order in the Pro Shop?",
  "How about you book Mike for Friday",
  "How about you text Mike",
  "What should I text Kayla? Tell her yes",
  "Is it done? Mark it done",
  "Book Mike Friday at 3",
  "Text Kayla that my appointment is done",
  "Yes.",
  "Yeah, go ahead",
  "Cancel Mike's appointment",
  "Make a work order for Mike to plug his Phaze",
  "What if we move Mike to 4?",
  "Do you want to remind me tomorrow?",
  "Is it ok to delete that order?",
  "Who should I call? Call Mike",
  "When you get a chance, order more thumb tape",
  "Put in a ProShop stock order for a 15-pound Pitch Black",
  "Do I have any appointments today? Cancel the 3 o'clock",
  "",
];

test("sendPlan: plain questions that change nothing go at once", () => {
  for (const w of NOW) assert.equal(sendPlan(w), "now", w);
});

test("sendPlan: anything that might change something keeps today's safety", () => {
  for (const w of PRESS) {
    assert.equal(sendPlan(w), "press", w);
    assert.equal(sendPlan(w, { handsFree: true }), COUNTDOWN_S, w);
  }
  assert.equal(COUNTDOWN_S, 3);
});

test("sendPlan: an answer to EDITH's own question is never sent at once", () => {
  assert.equal(sendPlan("Do I have any appointments today?", { answering: true }), "press");
  assert.equal(sendPlan("What time is that appointment at?", { answering: true, handsFree: true }), 3);
  assert.equal(sendPlan("Do I have any appointments today?", { handsFree: true }), "now");
});

// ---------- hands-free hears sooner ----------

function chunk(level: number): Uint8Array {
  const out = new Uint8Array(3200);
  const v = new DataView(out.buffer);
  for (let i = 0; i < 1600; i++) v.setInt16(i * 2, i % 2 ? level : -level, true);
  return out;
}
const quiet = (n: number) => Array.from({ length: n }, () => chunk(80));
const voice = (n: number) => Array.from({ length: n }, () => chunk(4000));

function steps(h: EarlyHearing, chunks: Uint8Array[]) {
  const out: { at: number; step: NonNullable<ReturnType<EarlyHearing["feed"]>> }[] = [];
  chunks.forEach((c, i) => { const s = h.feed(c); if (s) out.push({ at: i, step: s }); });
  return out;
}

test("an early guess starts at 500 ms of quiet and is used when the quiet reaches 900 ms", () => {
  const h = new EarlyHearing();
  const got = steps(h, [...quiet(20), ...voice(10), ...quiet(12)]);
  assert.equal(got.length, 2);
  assert.ok("early" in got[0].step);
  assert.equal(got[0].at, 20 + 10 + 4, "fifth quiet chunk: 500 ms");
  assert.ok("done" in got[1].step);
  assert.equal(got[1].at, 20 + 10 + 8, "ninth quiet chunk: 900 ms");
  const early = got[0].step as { early: Uint8Array[]; id: number };
  assert.equal((got[1].step as { useEarly: number | null }).useEarly, early.id);
});

test("if speech goes on, the early guess is thrown away and the phrase isn't sent twice", () => {
  const h = new EarlyHearing();
  const got = steps(h, [...quiet(20), ...voice(10), ...quiet(6), ...voice(8), ...quiet(12)]);
  const kinds = got.map((g) => Object.keys(g.step)[0]);
  assert.deepEqual(kinds, ["early", "drop", "early", "done"]);
  const [first, drop, second, done] = got.map((g) => g.step) as [{ id: number }, { drop: number }, { id: number }, { useEarly: number | null; done: Uint8Array[] }];
  assert.equal(drop.drop, first.id);
  assert.equal(done.useEarly, second.id);
});

test("one early guess at a time: while one is still out, the phrase is heard the normal way", () => {
  const h = new EarlyHearing();
  h.inFlight = true;
  const got = steps(h, [...quiet(20), ...voice(10), ...quiet(12)]);
  assert.deepEqual(got.map((g) => Object.keys(g.step)[0]), ["done"]);
  assert.equal((got[0].step as { useEarly: number | null }).useEarly, null);
});

test("a cough gets no early guess, and PhraseCatcher alone works as before", () => {
  const h = new EarlyHearing();
  assert.deepEqual(steps(h, [...quiet(20), ...voice(3), ...quiet(12)]), []);
  const c = new PhraseCatcher();
  let phrases = 0;
  for (const x of [...quiet(20), ...voice(10), ...quiet(12)]) if (c.feed(x)) phrases++;
  assert.equal(phrases, 1);
  assert.equal(c.peek(), null);
});

// ---------- the phone voice ----------

type Utt = { text: string; onstart?: () => void; onerror?: (e: { error: string }) => void; onend?: () => void; voice?: unknown; lang?: string; rate?: number; volume?: number };

function fakePhone({ starts = true } = {}) {
  const spoken: Utt[] = [];
  let cancels = 0;
  let speaking = false;
  let voiceCalls = 0;
  const listeners: Record<string, () => void> = {};
  const synth = {
    get speaking() { return speaking; },
    pending: false,
    speak(u: Utt) {
      spoken.push(u);
      if (starts && u.text.trim()) { speaking = true; queueMicrotask(() => u.onstart?.()); }
    },
    cancel() { cancels++; speaking = false; },
    getVoices() { voiceCalls++; return [{ name: "Ava (Enhanced)", lang: "en-US" }]; },
    addEventListener(name: string, fn: () => void) { listeners[name] = fn; },
  };
  (globalThis as Record<string, unknown>).window = { speechSynthesis: synth };
  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class { text: string; constructor(t: string) { this.text = t; } };
  return { synth, spoken, cancels: () => cancels, voiceCalls: () => voiceCalls, fire: (n: string) => listeners[n]?.(), setStarts: (v: boolean) => { starts = v; } };
}

test("a phone voice that failed isn't waited for again for 10 minutes; a setting change or a tap tries it again", async () => {
  const phone = fakePhone({ starts: false });
  let t = 1_000_000;
  const mac: string[] = [];
  const v = new Voice(async (w) => { mac.push(w); return ""; }, () => t);
  const realTimeout = globalThis.setTimeout;
  // Make the 2.5 s wait instant for the test.
  (globalThis as Record<string, unknown>).setTimeout = ((fn: () => void, ms?: number) => realTimeout(fn, Math.min(ms ?? 0, 5))) as typeof setTimeout;
  try {
    await v.say("one");
    assert.equal(phone.spoken.length, 1);
    await v.say("two");
    assert.equal(phone.spoken.length, 1, "not tried again within 10 minutes");
    assert.deepEqual(mac, ["one", "two"]);
    t += 11 * 60_000;
    await v.say("three");
    assert.equal(phone.spoken.length, 2, "tried again after 10 minutes");
    v.rate = 1.2;
    await v.say("four");
    assert.equal(phone.spoken.length, 3, "a settings change resets it");
    v.unlock();
    const before = phone.spoken.length;
    await v.say("five");
    assert.equal(phone.spoken.length, before + 1, "a tap (unlock) resets it too");
  } finally { (globalThis as Record<string, unknown>).setTimeout = realTimeout; }
});

test("after the phone voice works once, the wait for it to start is shorter", async () => {
  const phone = fakePhone({ starts: true });
  let t = 0;
  const waits: number[] = [];
  const realTimeout = globalThis.setTimeout;
  (globalThis as Record<string, unknown>).setTimeout = ((fn: () => void, ms?: number) => { waits.push(ms ?? 0); return realTimeout(fn, Math.min(ms ?? 0, 5)); }) as typeof setTimeout;
  try {
    const v = new Voice(async () => "", () => t);
    assert.equal(await v.say("one"), "phone");
    assert.ok(v.startedAt >= 0);
    await v.say("two");
    assert.ok(waits.includes(2500));
    assert.ok(waits.includes(1200));
    assert.equal(phone.spoken.length, 2);
  } finally { (globalThis as Record<string, unknown>).setTimeout = realTimeout; }
});

test("stop() cancels only real speech, and a speak right after a real cancel waits 60 ms", async () => {
  const phone = fakePhone({ starts: true });
  let t = 5000;
  const v = new Voice(async () => "", () => t);
  v.stop();
  assert.equal(phone.cancels(), 0, "nothing to cancel, so no cancel");
  const waits: number[] = [];
  const realTimeout = globalThis.setTimeout;
  (globalThis as Record<string, unknown>).setTimeout = ((fn: () => void, ms?: number) => { waits.push(ms ?? 0); return realTimeout(fn, Math.min(ms ?? 0, 5)); }) as typeof setTimeout;
  try {
    await v.say("one");             // speaking now
    await v.say("two");             // cancels "one", then waits before speaking
    assert.equal(phone.cancels(), 1);
    assert.ok(waits.includes(60));
  } finally { (globalThis as Record<string, unknown>).setTimeout = realTimeout; }
});

test("the picked voice is kept until the phone's voices change", async () => {
  const phone = fakePhone({ starts: true });
  const v = new Voice(async () => "");
  await v.say("one");
  await v.say("two");
  assert.equal(phone.voiceCalls(), 1);
  phone.fire("voiceschanged");
  await v.say("three");
  assert.equal(phone.voiceCalls(), 2);
  assert.equal((phone.spoken[2].voice as { name: string }).name, "Ava (Enhanced)");
});

// ---------- turns ----------

test("turn ids are short, lower-case and differ each time", () => {
  const a = newTurnId(1000), b = newTurnId(1000);
  assert.match(a, /^[a-z0-9]{1,12}$/);
  assert.notEqual(a, b);
});

test("a turn's timing is whole ms, sent once, and an older turn's marks are ignored", () => {
  const c = new TurnClock();
  c.begin("t1", 1000);
  c.mark("t1", "release", 3100.4);
  c.mark("t1", "heard", 3400);
  c.mark("old", "heard", 9999);
  c.mark("t1", "sent", 3400);
  c.mark("t1", "answer", 5200);
  c.mark("t1", "spoke", 5500);
  assert.deepEqual(c.report("t1"), { turn: "t1", held: 2100, listen: 300, confirm: 0, ask: 1800, speakStart: 300, total: 2400 });
  assert.equal(c.report("t1"), null, "only once");
  c.begin("t2", 0);
  assert.equal(c.report("t2"), null, "no answer, nothing to send");
  assert.equal(c.report("t1"), null, "an older turn");
});

test("a question that is really a request still waits for a press", () => {
  for (const w of ["What about Friday at 5 for Mike?", "Do we schedule Mike for Friday", "Is there room to drill Mike's ball Friday, log it"]) {
    assert.equal(sendPlan(w), "press", w);
  }
  for (const w of ["What's my schedule today?", "What about tomorrow?", "How about South Side?"]) assert.equal(sendPlan(w), "now", w);
  assert.equal(sendPlan("What about tomorrow?", { answering: true }), "press");
});

test("an empty voice list isn't remembered: iOS loads its voices late", async () => {
  const picked: string[] = [];
  let voices: { name: string; lang: string }[] = [];
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
  g.SpeechSynthesisUtterance = class { voice: { name: string } | null = null; onstart = () => {}; };
  g.window = { speechSynthesis: { speaking: false, pending: false, cancel() {}, getVoices: () => voices,
    speak(u: { voice: { name: string } | null; onstart: () => void }) { picked.push(u.voice?.name || "none"); u.onstart(); } } };
  try {
    const v = new Voice(async () => "");
    v.voiceName = "Ava";
    await v.say("one");
    voices = [{ name: "Samantha", lang: "en-US" }, { name: "Ava", lang: "en-US" }];
    await v.say("two");
    assert.deepEqual(picked, ["none", "Ava"]);
  } finally { Object.assign(g, before); }
});
