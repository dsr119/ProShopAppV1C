import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, alertsTitle, applySeen, buildAlerts, mailDetail, mailLabel, newArrivals, newestAt, noSeen, noticeText, readSeen,
  trimSeen, waitingFor, type MailInfo } from "../src/alerts.ts";
import type { Chat } from "../src/texts.ts";
import type { Todo } from "../src/todo.ts";
import type { Appointment } from "../src/shop.ts";

const NOW = new Date("2026-12-25T18:00:00Z");   // 1 PM in the shop
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60000).toISOString();
const chat = (id: string, o: Partial<Chat> & { text?: string; me?: boolean; mins?: number } = {}): Chat => ({
  id, name: o.name || id, group: !!o.group, canReply: !o.group, unread: o.unread ?? 0, shop: o.shop,
  waitingSince: o.waitingSince === undefined ? (o.me ? null : minsAgo(o.mins ?? 5)) : o.waitingSince,
  last: { me: !!o.me, from: o.me ? "Me" : o.name || id, text: o.text || "hi", at: minsAgo(o.mins ?? 5) },
});
const todo = (id: number, title: string, due: string | null, done = false): Todo =>
  ({ id, uid: `u${id}`, title, notes: "", due, time: null, important: false, tags: [], project: null, done });
const appt = (id: string, time: string, name: string, day = "2026-12-25", place = "Valley"): Appointment =>
  ({ id, customer_name: name, phone: null, service: "Drill", location: place, appt_date: day, appt_time: time, completed: false, notes: null });

const base = { seen: noSeen(), todos: [], appts: [], place: "Valley" as const, mail: null, now: NOW, today: "2026-12-25", nowTime: "13:00:00" };

test("new texts come first, shop customers before everyone else", () => {
  const out = buildAlerts({ ...base, chats: [
    chat("n:Amy", { name: "Amy Smith", unread: 1, text: "Lunch?" }),
    chat("n:Mike", { name: "Mike Jones", unread: 2, shop: true, text: "Is my ball done?" }),
  ] });
  assert.deepEqual(out.map((a) => a.label), ["● Shop · Mike: Is my ball done?", "● Amy: Lunch?"]);
  assert.equal(out[0].chatId, "n:Mike");
});

test("opening a text on the glasses counts as seen until a newer one comes", () => {
  const c = chat("n:Mike", { unread: 1, mins: 5 });
  const seen = { texts: { "n:Mike": minsAgo(5) }, settled: {} };
  assert.equal(buildAlerts({ ...base, seen, chats: [c] }).filter((a) => a.kind === "text").length, 0);
  assert.equal(applySeen([c], seen)[0].unread, 0);
  const newer = chat("n:Mike", { unread: 2, mins: 1 });
  assert.equal(buildAlerts({ ...base, seen, chats: [newer] })[0].kind, "text");
  assert.equal(applySeen([newer], seen)[0].unread, 2);
});

test("unanswered texts: shop after an hour, others after four, gone after three days or when settled", () => {
  const shop = chat("n:Mike", { name: "Mike", shop: true, mins: 90, waitingSince: minsAgo(90) });
  const other = chat("n:Amy", { mins: 90, waitingSince: minsAgo(90) });
  assert.equal(waitingFor(shop, noSeen(), NOW), 90);
  assert.equal(waitingFor(other, noSeen(), NOW), null);
  assert.equal(waitingFor(chat("n:Amy", { mins: 300, waitingSince: minsAgo(300) }), noSeen(), NOW), 300);
  assert.equal(waitingFor(chat("n:Old", { waitingSince: minsAgo(5000) }), noSeen(), NOW), null);
  assert.equal(waitingFor(chat("n:Me", { me: true }), noSeen(), NOW), null);
  assert.equal(waitingFor(shop, { texts: {}, settled: { "n:Mike": minsAgo(90) } }, NOW), null);
  const out = buildAlerts({ ...base, chats: [shop] });
  assert.equal(out[0].label, "Reply? 1h · Shop · Mike: hi");
  assert.deepEqual([ago(5), ago(61), ago(3000)], ["5m", "1h", "2d"]);
});

test("urgent email, the next appointment and due to-dos join the list in order", () => {
  const mail: MailInfo = { accounts: 1, items: [
    { n: 4, from: "Bank", subject: "Card", summary: "Card payment failed", urgent: true, at: minsAgo(60) },
    { n: 5, from: "Shop Supplier", subject: "Order", summary: "Shipped", urgent: false, at: minsAgo(30) },
  ] };
  const out = buildAlerts({ ...base, chats: [], mail,
    appts: [appt("1", "11:00:00", "Early Bird"), appt("2", "16:00:00", "Sample Bowler"), appt("3", "14:00:00", "Other House", "2026-12-25", "South Side")],
    todos: [todo(1, "Order tape", "2026-12-25"), todo(2, "Call supplier", "2026-12-20"), todo(3, "Later", "2026-12-30"), todo(4, "Done", "2026-12-25", true)] });
  assert.deepEqual(out.map((a) => a.label), [
    "Email · Bank: Card payment failed", "Next 4p · Sample Bowler: Drill", "Late · Call supplier", "Today · Order tape"]);
  assert.match(out[1].detail || "", /Sample Bowler/);
  assert.equal(alertsTitle(out), "ALERTS · 4 · press to open · double: back");
  assert.equal(alertsTitle([]), "ALERTS · double: back");
  for (const a of out) assert.ok(new TextEncoder().encode(a.label).length <= 63, a.label);
});

test("the pop-up: only texts newer than the last look that haven't been seen", () => {
  const old = chat("n:Amy", { unread: 1, mins: 30 });
  const fresh = chat("n:Mike", { name: "Mike Jones", unread: 1, mins: 1, shop: true, text: "Are you open tomorrow?" });
  const mine = chat("n:Me", { me: true, mins: 0 });
  const since = minsAgo(10);
  assert.deepEqual(newArrivals([old, fresh, mine], since, noSeen()).map((c) => c.id), ["n:Mike"]);
  assert.equal(newestAt([old, fresh]), fresh.last.at);
  assert.equal(newestAt(null), "");
  const t = noticeText(fresh);
  assert.match(t, /^Shop text · Mike Jones · \d/);
  assert.match(t, /"Are you open tomorrow\?"\nPress: reply · Double: later$/);
  assert.match(noticeText(chat("g1", { group: true, unread: 1 })), /Press: read/);
});

test("seen is stored small and survives junk", () => {
  assert.deepEqual(readSeen("not json"), noSeen());
  assert.deepEqual(readSeen(null), noSeen());
  const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`c${i}`, minsAgo(i)]));
  assert.equal(Object.keys(trimSeen({ texts: many, settled: {} }).texts).length, 60);
});

test("email lines", () => {
  const m = { n: 7, from: "Bank", subject: "Card", summary: "Card payment failed", urgent: true, at: minsAgo(60) };
  assert.equal(mailLabel(m), "! Bank: Card payment failed");
  assert.match(mailDetail(m), /^URGENT · Bank · /);
  assert.match(mailDetail(m), /read email 7/);
});
