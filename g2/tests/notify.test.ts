import { test } from "node:test";
import assert from "node:assert/strict";
import { Notices, fromPerson, noticeWords, type Notice } from "../src/notify.ts";

const T0 = 1_800_000_000_000;
const ctx = (over: Partial<{ now: number; free: boolean; screenOn: boolean; quietUntil: number }> = {}) =>
  ({ now: T0, free: true, screenOn: true, quietUntil: 0, ...over });
const text = (chatId: string, at: number, body = "hi", who = "Sarah"): Notice =>
  ({ key: `t:${chatId}:${at}`, kind: "text", who, body, at, level: "now", chatId });

test("texts from one person wait as one, with a count", () => {
  const q = new Notices();
  assert.equal(q.post(text("s", T0 - 3000, "one")), true);
  assert.equal(q.post(text("s", T0 - 2000, "two")), true);
  assert.equal(q.post(text("s", T0 - 1000, "three")), true);
  assert.equal(q.waiting.length, 1);
  const n = q.next(ctx())!;
  assert.equal(n.notice.count, 3);
  assert.equal(n.notice.body, "three");
  assert.match(noticeWords(n.notice, n.index, n.total, true), /^Text · Sarah \(3\)\nthree\nPress: reply/);
});

test("never twice for the same key, also after a restart", () => {
  const q = new Notices();
  q.post(text("s", T0));
  const n = q.next(ctx())!.notice;
  q.markShown(n);
  assert.equal(q.post(text("s", T0)), false);
  assert.equal(q.next(ctx()), null);
  const again = new Notices(q.shownKeys());
  assert.equal(again.post(text("s", T0)), false);
});

test("several waiting: 1 of 3, swipe goes to the next", () => {
  const q = new Notices();
  q.post(text("a", T0 - 3000, "x", "Ann"));
  q.post(text("b", T0 - 2000, "y", "Bob"));
  q.post({ key: "m:1", kind: "mail", who: "Boss", body: "Call me", at: T0 - 1000, level: "soon" });
  const first = q.next(ctx())!;
  assert.deepEqual([first.notice.who, first.index, first.total], ["Ann", 1, 3]);
  const second = q.next(ctx(), first.notice.key)!;
  assert.deepEqual([second.notice.who, second.index], ["Bob", 2]);
  assert.match(noticeWords(second.notice, second.index, second.total), /Bob · 2 of 3/);
  assert.equal(q.next(ctx(), "m:1")!.notice.who, "Ann");   // wraps
});

test("held while busy; soon needs the screen on; quiet never pops up", () => {
  const q = new Notices();
  q.post(text("a", T0));
  assert.equal(q.next(ctx({ free: false })), null);
  assert.ok(q.next(ctx({ screenOn: false })));   // a text can light a sleeping screen
  const m = new Notices();
  m.post({ key: "m:1", kind: "mail", who: "Boss", body: "x", at: T0, level: "soon" });
  assert.equal(m.next(ctx({ screenOn: false })), null);
  assert.ok(m.next(ctx()));
  assert.equal(m.post({ key: "g:1", kind: "text", who: "Group", body: "x", at: T0, level: "quiet", chatId: "g" }), false);
});

test("older than 10 minutes when its turn comes: straight to Alerts", () => {
  const q = new Notices();
  q.post(text("a", T0 - 11 * 60000));
  assert.equal(q.next(ctx()), null);
  assert.equal(q.waiting.length, 0);
  assert.equal(q.seen(`t:a:${T0 - 11 * 60000}`), true);
});

test("quiet hour: only location reminders and the 15-minute appointment get through", () => {
  const q = new Notices();
  q.post(text("a", T0));
  q.post({ key: "a15:1", kind: "appt", who: "Joe at 4:00", body: "Drill", at: T0, level: "now" });
  q.post({ key: "p:1", kind: "place", who: "Main building", body: "Email the tickets", at: T0, level: "now" });
  const quiet = ctx({ quietUntil: T0 + 3600000 });
  assert.deepEqual(q.ready(quiet).map((n) => n.kind), ["appt", "place"]);
  assert.equal(q.ready(ctx()).length, 3);
});

test("Alerts and Texts showing a text means it won't pop up", () => {
  const q = new Notices();
  q.post(text("a", T0 - 2000));
  q.post(text("a", T0 - 1000));
  q.markKeys([`t:a:${T0 - 2000}`]);
  assert.equal(q.waiting.length, 1);   // the newer one still waits
  q.markKeys([`t:a:${T0 - 1000}`]);
  assert.equal(q.waiting.length, 0);
});

test("only people pop up: not groups, not short codes", () => {
  assert.equal(fromPerson({ group: false, id: "iMessage;-;+15705551234", name: "Sarah" }), true);
  assert.equal(fromPerson({ group: true, id: "chat123", name: "Family" }), false);
  assert.equal(fromPerson({ group: false, id: "SMS;-;72975", name: "72975" }), false);
  assert.equal(fromPerson({ group: false, id: "SMS;-;227898", name: "227-898" }), false);
});
