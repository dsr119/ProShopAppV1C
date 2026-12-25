import { test } from "node:test";
import assert from "node:assert/strict";
import { boardHead, cardActions, cardLabel, columnBox, firstFocus, moveFocus, stripBox, withMove, type Board, type Card } from "../src/board.ts";
import type { Todo } from "../src/todo.ts";

const today = "2026-12-24";
const todo = (id: number, title: string, done = false): Todo =>
  ({ id, uid: `t${id}`, title, notes: "", due: null, time: null, important: false, tags: [], project: null, done });
const card = (id: number, title: string, status: Card["status"], o: Partial<Card> = {}): Card =>
  ({ id, uid: `p${id}`, title, notes: "", due: null, status, tags: [], tasks: [], ...o });

const board: Board = {
  projects: [
    card(9, "Integrate Todo into the glasses", "backlog"),
    ...[14, 13, 12, 11, 8, 7, 6, 5].map((id) => card(id, `Project number ${id}`, "todo")),
    card(4, "Clean Room", "doing"),
  ],
  tasks: [],
};

test("columns show their name, count and as many short titles as fit", () => {
  assert.equal(columnBox(board, 1), "BACKLOG 1\nIntegrate To…");
  const todoCol = columnBox(board, 2).split("\n");
  assert.equal(todoCol[0], "TO DO 8");
  assert.equal(todoCol.length, 7);
  assert.equal(todoCol[6], "+3 more");
  assert.equal(columnBox(board, 4), "DONE 0\n·");
  assert.equal(columnBox(null, 3, "Couldn't load: update EDITH on the Mac"), "DOING\nCouldn't load: update EDITH on the Mac");
});

test("the board opens on Doing when it has cards, and swipes stop at the ends", () => {
  assert.equal(firstFocus(board), 3);
  assert.equal(firstFocus({ projects: [card(1, "A", "todo")], tasks: [] }), 2);
  assert.equal(moveFocus(4, "down"), 4);
  assert.equal(moveFocus(0, "up"), 0);
  assert.equal(moveFocus(2, "up"), 1);
  assert.match(boardHead(0), /the to-do list/);
});

test("the strip sums up the to-do list", () => {
  assert.equal(stripBox([todo(1, "Clean Car"), todo(2, "Shoes and bags"), todo(3, "Clean room", true)]),
    "TO-DO LIST · 2 open · Clean Car · Shoes and bags");
  assert.equal(stripBox([]), "TO-DO LIST · nothing open");
});

test("a card offers the next column first, then the rest, then its tasks", () => {
  const c = card(1, "Proshop Website", "todo", { due: "2026-12-20", tasks: [todo(6, "Organize shoes", true), todo(7, "Add a search box")] });
  assert.deepEqual(cardActions(c).map((a) => a.label),
    ["▶ Move to Doing", "▶ Move to Done", "◀ Back to Backlog", "Task · Add a search box", "Done · Organize shoes"]);
  assert.match(cardLabel(c, today), /^Proshop Website · 1\/2 · late /);
  assert.deepEqual(cardActions(card(2, "x", "done")).map((a) => a.move), ["doing", "todo", "backlog"]);
});

test("moving a card puts it on top of its new column", () => {
  const b = withMove(board, 5, "doing");
  assert.deepEqual(b.projects.filter((p) => p.status === "doing").map((p) => p.id), [5, 4]);
  const done = withMove(board, 4, "done");
  assert.deepEqual(done.projects.at(-1)!.id, 4);
  assert.equal(done.projects.at(-1)!.status, "done");
});
