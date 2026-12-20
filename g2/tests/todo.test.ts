import { test } from "node:test";
import assert from "node:assert/strict";
import { newWish, sortTodos, todoDetail, todoLabel, todoNav, todoRows, type Todo } from "../src/todo.ts";

const TODAY = "2026-12-20";   // a Sunday
const t = (id: number, title: string, due: string | null, o: Partial<Todo> = {}): Todo =>
  ({ id, uid: `u${id}`, title, notes: "", due, time: null, important: false, tags: [], project: null, done: false, ...o });

const LIST = [
  t(1, "Renew domain", null),
  t(2, "Swap SSD", "2026-12-23"),
  t(3, "Call Mike", TODAY),
  t(4, "Order thumb tape", "2026-12-19", { important: true }),
  t(5, "Restock grips", TODAY, { done: true }),
  t(6, "Starred today", TODAY, { important: true }),
];

test("overdue first, then today (starred first), coming up, no date, done today last", () => {
  assert.deepEqual(sortTodos(LIST, TODAY).map((x) => x.id), [4, 6, 3, 2, 1, 5]);
});

test("labels say when, star and done, and fit 64 characters", () => {
  assert.equal(todoLabel(LIST[3], TODAY), "★ Yesterday · Order thumb tape");
  assert.equal(todoLabel(LIST[2], TODAY), "Today · Call Mike");
  assert.equal(todoLabel(LIST[1], TODAY), "Wed · Swap SSD");
  assert.equal(todoLabel(LIST[0], TODAY), "Renew domain");
  assert.equal(todoLabel(LIST[4], TODAY), "Done · Restock grips");
  assert.equal(todoLabel(t(9, "Old", "2026-12-10"), TODAY), "Late 12/10 · Old");
  assert.equal(todoLabel(t(9, "x".repeat(90), null), TODAY).length, 64);
});

test("details show due, project, tags, notes and what a press does", () => {
  const d = todoDetail(t(7, "Swap SSD", "2026-12-23", { project: "Shop PC", tags: ["iu19"], notes: "Samsung 1TB" }), TODAY);
  assert.match(d, /^Swap SSD\nDue Wed Dec 23\nProject: Shop PC\n#iu19\nNote: Samsung 1TB\n\nPress: mark done$/);
  assert.match(todoDetail(LIST[3], TODAY), /Overdue: was due Sat Dec 19/);
  assert.match(todoDetail(LIST[4], TODAY), /put it back on the list$/);
});

test("the list caps at the firmware's 20 rows and says where the rest are", () => {
  const many = Array.from({ length: 25 }, (_, i) => t(i + 1, `Task ${i + 1}`, null));
  const rows = todoRows(many, TODAY);
  assert.equal(rows.length, 20);
  assert.equal(rows[19].label, "…6 more in Punchlist");
  assert.equal(todoRows([], TODAY)[0].label, "Nothing on the list");
  assert.equal(rows[0].todo?.id, 1);
});

test("the dashboard line counts open, late and due today", () => {
  assert.equal(todoNav(LIST, TODAY), "▶ To-do · 5 open · 1 late · 2 today");
  assert.equal(todoNav(null, TODAY), "▶ To-do");
});

test("a screen wish is acted on once, and not when it's old", () => {
  const now = Date.parse("2026-12-20T12:00:30Z");
  const w = { id: "a1", screen: "todos", arg: null, at: "2026-12-20T12:00:00Z" };
  assert.equal(newWish(w, "", now)?.screen, "todos");
  assert.equal(newWish(w, "a1", now), null);
  assert.equal(newWish(w, "", now + 60_000), null);
  assert.equal(newWish({ screen: null }, "", now), null);
  assert.equal(newWish({ ...w, screen: "weather" }, "", now), null);
});
