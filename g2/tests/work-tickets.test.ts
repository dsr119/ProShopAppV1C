// Work Tickets on the glasses: the list now comes from the Mac (edith-agent
// src/work-tickets.mjs, tested there). These check what the glasses draw.
// Made-up tickets only: this repo is public.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detailText, maskSecrets, noteDate, rowLabel, shortName, shortTime, type Ticket } from "../src/work/tickets.ts";
import { emptyRows, NOT_CONNECTED, phoneLine, problemRows, putBack, statusText, summaryText, takeOff, titleText, wrapRows, type WorkView } from "../src/work/list.ts";
import { demoWork } from "../src/work/demo.ts";
import { fitItem } from "../src/shop.ts";
import type { WorkList } from "../src/work/api.ts";

const bytes = (s: string) => new TextEncoder().encode(s).length;
const NOW = new Date("2026-12-23T19:10:00Z");   // 2:10 PM in New York
const t = (id: number, o: Partial<Ticket> = {}): Ticket => ({ id, title: `Ticket ${id}`, state: "In Progress", requester: "Sample Teacher", type: "IT Support",
  mine: true, note: null, opened: NOW.toISOString(), updated: NOW.toISOString(), done: false, ...o });
const list = (o: Partial<WorkList> = {}): WorkList => ({ connected: true, at: NOW.toISOString(), mine: [t(1), t(2)], queue: [t(3, { mine: false, state: "Open" })], ...o });
const v = (o: Partial<WorkView> = {}): WorkView => ({ hasCode: true, list: list(), loading: false, offline: false, message: "", ...o });

test("glasses text fits, and passwords stay hidden", () => {
  assert.equal(shortName("Ann Example"), "A. Example");
  assert.equal(noteDate("Wed, 04 Nov 2026 08:38:54 (UTC -05:00)"), "Nov 4 8:38a");
  const long = t(2101, { title: "A very long ticket title that goes on and on about the projector in room twelve", requester: "Sample Teacher" });
  assert.ok(bytes(fitItem(rowLabel(long))) <= 63);
  assert.match(rowLabel(t(5, { state: "Awaiting Reply" })), /· waiting$/);
  const secret = t(9, { title: "Reset, pw: Tiger22", note: { author: "Helpdesk", date: "x", text: "Her password is Tiger22! ok" } });
  assert.doesNotMatch(detailText(secret) + rowLabel(secret), /Tiger22/);
  assert.equal(maskSecrets("PIN=1234"), "PIN=••••");
  assert.ok(detailText(t(1, { note: { author: "Helpdesk", date: "x", text: "y".repeat(2000) } })).length <= 330);
  assert.equal(shortTime(NOW.toISOString()), "2:10p");
});

test("title and empty list say what's going on", () => {
  assert.equal(titleText(v()), "WORK TICKETS · 2 mine 2:10p");
  assert.equal(statusText(v({ offline: true })), "offline · 2:10p");
  assert.equal(statusText(v({ list: list({ stale: true }) })), "from 2:10p");
  assert.equal(statusText(v({ list: null, loading: true })), "loading…");
  assert.equal(statusText(v({ message: "✓ #2 checked off" })), "✓ #2 checked off");
  assert.deepEqual(emptyRows(v({ hasCode: false })), ["Set the glasses code on your phone"]);
  assert.deepEqual(emptyRows(v({ list: null })), ["Loading…"]);
  assert.deepEqual(emptyRows(v({ list: null, offline: true })), ["Mac offline: press to try again"]);
  assert.deepEqual(emptyRows(v({ list: { connected: false, problem: NOT_CONNECTED, mine: [], queue: [] } })), [NOT_CONNECTED]);
  const refused = emptyRows(v({ list: { connected: false, problem: "The work mailbox refused the password. Run edith work connect again.", mine: [], queue: [] } }));
  assert.ok(refused.length === 2 && refused.every((r) => bytes(r) <= 63), String(refused));
  assert.deepEqual(emptyRows(v({ list: list({ mine: [], queue: [] }) })), ["Nothing open. Nice."]);
  assert.deepEqual(problemRows(v({ list: list({ problem: "2 helpdesk emails are in Spam" }) })), ["! 2 helpdesk emails are in Spam"]);
  assert.deepEqual(wrapRows("a b c", 3), ["a b", "c"]);
});

test("hub count and the phone's status line carry counts, never ticket text", () => {
  assert.equal(summaryText(v()), "2 mine · 1 new");
  assert.equal(summaryText(v({ hasCode: false })), "set up on phone");
  assert.equal(summaryText(v({ list: { connected: false, mine: [], queue: [] } })), "set up on the Mac");
  assert.equal(phoneLine(v()), "Connected: 2 mine, 1 new. Updated 2:10p.");
  assert.equal(phoneLine(v({ list: { connected: false, problem: NOT_CONNECTED, mine: [], queue: [] } })), NOT_CONNECTED);
  assert.doesNotMatch(phoneLine(v()), /Ticket 1|Sample/);
});

test("check off takes a ticket off; a refusal puts it back where it was", () => {
  const before = list();
  const taken = takeOff(before, 1)!;
  assert.deepEqual(taken.list.mine.map((x) => x.id), [2]);
  assert.deepEqual(putBack(taken.list, taken).mine.map((x) => x.id), [1, 2]);
  const q = takeOff(before, 3)!;
  assert.deepEqual([q.where, q.list.queue.length], ["queue", 0]);
  // A newer list that already has it is left alone.
  assert.deepEqual(putBack(before, taken).mine.map((x) => x.id), [1, 2]);
  assert.equal(takeOff(before, 99), null);
});

test("the demo list works with no Mac and no network", () => {
  const d = demoWork(NOW);
  assert.equal(d.connected, true);
  assert.ok(d.mine.length >= 3 && d.queue.length >= 1);
  assert.ok([...d.mine, ...d.queue].every((x) => bytes(fitItem(rowLabel(x))) <= 63));
  assert.ok(d.mine.every((x) => x.mine) && d.queue.every((x) => !x.mine));
});
