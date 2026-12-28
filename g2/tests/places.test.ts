import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlaces, isLong, placeLine, reminderDetail, reminderWords, toFix, type ReminderItem } from "../src/places.ts";
import { buildAlerts, noSeen } from "../src/alerts.ts";
import { noticeWords } from "../src/notify.ts";

const NOW = Date.parse("2026-12-28T19:41:00Z");   // 2:41 PM in New York
const item = (id: number, text = "Grab the projector", mins = 1, event: "arrive" | "leave" = "arrive"): ReminderItem =>
  ({ id, kind: "remind", place: "Main building", event, text, at: new Date(NOW - mins * 60000).toISOString() });

test("toFix: seconds or milliseconds, missing parts, driving", () => {
  assert.deepEqual(toFix({ latitude: 41, longitude: -75, accuracy: 12.4, timestamp: (NOW - 5000) / 1000 }, NOW), { lat: 41, lon: -75, accuracy: 12, age: 5, moving: false });
  assert.equal(toFix({ latitude: 41, longitude: -75, timestamp: NOW - 3000 }, NOW)!.age, 3);
  assert.deepEqual(toFix({ latitude: 41, longitude: -75 }, NOW), { lat: 41, lon: -75, accuracy: 100, age: 0, moving: false });
  assert.equal(toFix({ latitude: 41, longitude: -75, speed: 20 }, NOW)!.moving, true);
  assert.equal(toFix({ latitude: NaN, longitude: -75 }, NOW), null);
  assert.equal(toFix(null, NOW), null);
});

test("the pop-up, short and long", () => {
  assert.deepEqual(reminderWords(item(1, "Grab the projector", 0)), { who: "At Main building · 2:41 PM", body: '"Grab the projector"', long: false });
  // The longest one a press finishes still shows whole in the pop-up.
  const edge = reminderWords(item(1, "y".repeat(130), 0));
  assert.equal(edge.long, false);
  assert.match(noticeWords({ key: "r:1", kind: "place", who: edge.who, body: edge.body, at: 0, level: "now", press: "done" }), /"y{130}"\nPress: done · Double: later$/);
  const long = item(2, "x".repeat(200), 0, "leave");
  assert.ok(isLong(long));
  assert.equal(reminderWords(long).who, "Leaving Main building · 2:41 PM");
  assert.match(reminderWords(long).body, /^"x+…"$/);
  assert.match(reminderDetail(long), /^Leaving Main building · 2:41 PM\n\nx{200}$/);
  assert.equal(placeLine({ id: 1, name: "Main building", saved: true, shortcut: { arrive: "2026", leave: null }, links: { arrive: "", leave: "" } }),
    "Main building · spot saved · Shortcut: arrive working, leave not set up");
});

test("Alerts: a place reminder comes after shop texts, before other texts", () => {
  const out = buildAlerts({ chats: [], seen: noSeen(), todos: [], appts: [], place: "Valley", mail: null, now: new Date(NOW), today: "2026-12-28", nowTime: "14:41:00",
    reminders: [item(3)] });
  assert.equal(out[0].kind, "place");
  assert.equal(out[0].label, "● At Main building: Grab the projector");
  assert.equal(out[0].reminder!.id, 3);
});

function host(o: { items?: ReminderItem[]; accept?: boolean; spot?: boolean } = {}) {
  const popped: number[] = [], sent: unknown[] = [];
  let accept = o.accept ?? true;
  const h = {
    location: async () => ({ latitude: 41, longitude: -75, accuracy: 10 }),
    api: {
      places: async () => ({ places: [{ id: 1, name: "Main building", saved: o.spot ?? true, shortcut: { arrive: null, leave: null }, links: { arrive: "a", leave: "l" } }], rules: [] }),
      save: async () => ({ say: "Saved." }),
      where: async (fix: unknown) => { sent.push(fix); return { ran: 0 }; },
      reminders: async () => ({ items: o.items || [] }),
      seen: async () => {},
    },
    ready: () => true,
    popUp: (r: ReminderItem) => { if (!accept) return false; popped.push(r.id); return true; },
    changed: () => {},
    store: { get: async () => "", set: async () => {} },
  };
  return { h, popped, sent, setAccept: (v: boolean) => { accept = v; } };
}

test("polling: offered until taken, never twice, old ones only in Alerts", async () => {
  const t = host({ items: [item(1), item(2, "old", 30)], accept: false });
  const p = createPlaces(t.h);
  await p.poll(NOW);
  assert.deepEqual(t.popped, []);
  t.setAccept(true);
  await p.poll(NOW);
  await p.poll(NOW);
  assert.deepEqual(t.popped, [1]);
  assert.equal(p.items().length, 2);
  await p.done(1);
  assert.deepEqual(p.items().map((i) => i.id), [2]);
});

test("where: nothing is sent with the setting off, or with no saved spot", async () => {
  const off = host();
  const p = createPlaces(off.h);
  await p.sendWhere(NOW);
  assert.equal(off.sent.length, 0);
  const none = host({ spot: false });
  const q = createPlaces(none.h);
  q.setOn(true);
  await q.sendWhere(NOW);
  assert.equal(none.sent.length, 0);
});

test("a list is opened by a press, not finished, and reads as a list", () => {
  const r = { ...item(1, "Your to-dos:\nOrder tape\nCall Sam", 0), kind: "todos" };
  assert.ok(isLong(r));
  assert.deepEqual(reminderWords(r), { who: "At Main building · 2:41 PM", body: "Your to-dos: Order tape · Call Sam", long: true });
});

test("where: catches up once the Mac answers again", async () => {
  const t = host();
  let up = false;
  const real = t.h.api.places;
  t.h.api.places = async () => { if (!up) throw new Error("the Mac isn't answering"); return real(); };
  const p = createPlaces(t.h);
  p.setOn(true);
  await p.sendWhere(NOW);
  assert.equal(t.sent.length, 0);
  up = true;
  await p.sendWhere(NOW);
  assert.equal(t.sent.length, 1);
});
