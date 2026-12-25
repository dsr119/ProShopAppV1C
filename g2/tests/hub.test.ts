import { test } from "node:test";
import assert from "node:assert/strict";
import { creditsLine, hubGrid, money, moveSel, statusBox, timeBox, weatherLine, type HubInfo } from "../src/hub.ts";

const info = (credits: HubInfo["credits"], weather: HubInfo["weather"] = null): HubInfo => ({ credits, weather, todosOpen: 3 });

test("credits line: what's left, else this month, else what to set up", () => {
  assert.equal(creditsLine(info({ ready: true, left: 31.42, spentMonth: 18.5 }), ""), "API: about $31.42 left");
  assert.equal(creditsLine(info({ ready: true, left: null, spentMonth: 4 }), ""), "API: $4.00 this month");
  assert.equal(creditsLine(info({ ready: false }), ""), "API: set up on the Mac");
  assert.match(creditsLine(info({ error: "Admin key refused" }), ""), /^API: Admin key refused/);
  assert.equal(creditsLine(null, ""), "API credits…");
  assert.match(creditsLine(null, "the Mac isn't answering"), /^Mac: the Mac isn't/);
  assert.equal(money(1234.5), "$1,234.50");
});

test("weather line fits the box", () => {
  assert.equal(weatherLine(info(null, { temp: 34, sky: "Cloudy", high: 38, low: 27, rain: 10 })), "34° Cloudy · 38°/27°");
  assert.equal(weatherLine(info(null, { temp: 50, sky: "Heavy rain", high: 52, low: 40, rain: 80 })), "50° Heavy rain · 80% rain");
  assert.match(weatherLine(info(null, null)), /location/);
});

test("the status box: weather, glasses battery, credits", () => {
  const box = statusBox(info({ ready: true, left: 31.42, asOf: "2026-12-23T13:05:00Z" }, { temp: 34, sky: "Cloudy", high: 38, low: 27, rain: 0 }), 82, "", true);
  assert.equal(box, "34° Cloudy · 38°/27°\nGlasses 82%\nAPI: about $31.42 left");
  for (const line of box.split("\n")) assert.ok(line.length <= 27, line);
  assert.match(statusBox(null, null, "", false), /Set the glasses code/);
});

test("eight circles in two rows; swipes walk them and wrap", () => {
  const apps = hubGrid({ shop: "2 appts today · 3 tickets", shopToday: 2, work: "3 mine", workMine: 3, todosOpen: 4, hasEdith: true });
  assert.deepEqual(apps.map((a) => a.id), ["shop", "work", "todo", "spec", "edith", "texts", "email", "alerts"]);
  assert.deepEqual(apps.map((a) => a.badge).slice(0, 4), ["2", "3", "4", ""]);
  assert.ok(apps.every((a) => a.label.length <= 9));
  // Every circle is a working app now: no "not built yet" placeholders.
  assert.deepEqual(apps.filter((a) => a.soon).map((a) => a.id), []);
  const more = hubGrid({ shop: "", shopToday: null, work: "", workMine: null, todosOpen: 0, hasEdith: true, alerts: 3,
    alertTop: "Shop · Mike: is my ball done?", mailNew: 1, mailAccounts: 1 });
  assert.equal(more[7].badge, "3");
  assert.equal(more[6].badge, "1");
  assert.equal(hubGrid({ shop: "", shopToday: null, work: "", workMine: null, todosOpen: 0, hasEdith: true, mailAccounts: 0 })[6].detail,
    "add an account on the Mac");
  assert.equal(moveSel(0, "down"), 1);
  assert.equal(moveSel(7, "down"), 0);
  assert.equal(moveSel(0, "up"), 7);
  assert.equal(timeBox("8:34 AM", "Thu Dec 25", apps[0]), "8:34 AM\nThu Dec 25\nPro Shop: 2 appts today · …");
});
