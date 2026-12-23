import { test } from "node:test";
import assert from "node:assert/strict";
import { appLabel, creditsBox, hubApps, hubHead, money, weatherBox, type HubInfo } from "../src/hub.ts";

const NOW = new Date("2026-12-23T15:00:00Z");   // 10 AM in New York
const info = (credits: HubInfo["credits"], weather: HubInfo["weather"] = null): HubInfo => ({ credits, weather, todosOpen: 3 });

test("credits: what's left, this month, and how fresh, in three short lines", () => {
  const box = creditsBox(info({ ready: true, left: 31.42, spentMonth: 18.5, asOf: "2026-12-23T13:05:00Z" }), "", NOW);
  assert.equal(box, "API CREDITS · as of 8:05 AM\nAbout $31.42 left\n$18.50 spent this month");
  const old = creditsBox(info({ ready: true, left: 1234.5, spentMonth: 0, asOf: "2026-12-22T02:00:00Z" }), "", NOW);
  assert.match(old, /as of Mon\nAbout \$1,234.50 left/);
  for (const line of box.split("\n")) assert.ok(line.length <= 27, line);
});

test("credits: no top-up, no admin key, errors, and not loaded yet", () => {
  assert.match(creditsBox(info({ ready: true, left: null, spentMonth: 4 }), "", NOW), /Set top-up on the Mac\n\$4.00 spent this month/);
  assert.match(creditsBox(info({ ready: false, note: "Add an Admin API key on the Mac" }), "", NOW), /Admin API key/);
  assert.match(creditsBox(info({ error: "Admin key refused" }), "", NOW), /Couldn't read: Admin key refused/);
  assert.equal(creditsBox(null, "", NOW), "API CREDITS\nLoading…");
  assert.match(creditsBox(null, "the Mac isn't answering. Is it on, and Tailscale too?", NOW), /the Mac isn't answering/);
});

test("weather: now, high and low, rain only when it's likely", () => {
  assert.equal(weatherBox(info(null, { temp: 34, sky: "Cloudy", high: 38, low: 27, rain: 10 })), "34° Cloudy\nHigh 38° · Low 27°");
  assert.match(weatherBox(info(null, { temp: 50, sky: "Rain", high: 52, low: 40, rain: 80 })), /80% chance of rain/);
  assert.match(weatherBox(info(null, null)), /location/);
  assert.match(weatherBox(info(null, { error: "Weather said 500" })), /Weather said 500/);
});

test("the head line and the app list", () => {
  assert.equal(hubHead("2:03 AM", "Wed Dec 23", 82, "Hold: EDITH"), "2:03 AM · Wed Dec 23 · Glasses 82%   Hold: EDITH");
  assert.equal(hubHead("2:03 AM", "Wed Dec 23", null, "Hold: EDITH"), "2:03 AM · Wed Dec 23   Hold: EDITH");
  const apps = hubApps({ shop: "2 appts today · 3 tickets", work: "3 mine · 2 new", todosOpen: 4, hasEdith: true });
  assert.deepEqual(apps.map((a) => a.id), ["shop", "work", "todo", "spec", "edith"]);
  assert.deepEqual(apps.map(appLabel).slice(0, 3), ["▶ Pro Shop · 2 appts today · 3 tickets", "▶ Work Tickets · 3 mine · 2 new", "▶ To-do · 4 open"]);
  assert.equal(appLabel(hubApps({ shop: "", work: "", todosOpen: null, hasEdith: false })[2]), "▶ To-do · set code on phone");
  assert.equal(money(0.5), "$0.50");
});
