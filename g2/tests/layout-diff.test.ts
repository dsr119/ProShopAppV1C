import { test } from "node:test";
import assert from "node:assert/strict";
import { diffLayout, staleTitle } from "../src/layout-diff.ts";

const listPage = (title: string, rows: string[], extra: object = {}) => ({
  containerTotalNum: 2,
  textObject: [{ containerID: 1, containerName: "title", content: title, textColor: 3, yPosition: 0 }],
  listObject: [{ containerID: 2, containerName: "list", yPosition: 32, itemContainer: { itemCount: rows.length, itemName: rows, isItemSelectBorderEn: 1 } }],
  menuObject: { menuItems: [{ itemName: "Refresh", itemID: 2 }] },
  ...extra,
});

test("nothing changed: nothing to send", () => {
  const a = listPage("TO-DO", ["a", "b"]);
  assert.deepEqual(diffLayout(JSON.stringify(a), listPage("TO-DO", ["a", "b"])), { kind: "same" });
});

test("only the title changed: one text, no rebuild (the highlight stays)", () => {
  const d = diffLayout(listPage("TO-DO · 2 open", ["a", "b"]), listPage("TO-DO · 3 open", ["a", "b"]));
  assert.deepEqual(d, { kind: "texts", texts: [{ containerID: 1, containerName: "title", content: "TO-DO · 3 open", textColor: 3 }] });
});

test("rows changed under Doug's finger: keep them, say so", () => {
  const d = diffLayout(listPage("TEXTS", ["Sarah", "Mike"]), listPage("TEXTS", ["Ann", "Sarah", "Joe", "Mike"]));
  assert.equal(d.kind, "listChanged");
  assert.equal(d.kind === "listChanged" && d.added, 2);
  assert.equal(staleTitle("TEXTS", 2), "TEXTS · 2 new · menu: Refresh");
  assert.equal(staleTitle("TEXTS · 2 new · menu: Refresh", 3), "TEXTS · 3 new · menu: Refresh");
  assert.equal(staleTitle("TEXTS", 0), "TEXTS · changed · menu: Refresh");
});

test("a list that only said Loading… is simply replaced", () => {
  assert.deepEqual(diffLayout(listPage("TEXTS", ["Loading…"]), listPage("TEXTS", ["Sarah"])), { kind: "rebuild" });
  assert.deepEqual(diffLayout(listPage("ALERTS", ["All clear. Nothing needs you right now."]), listPage("ALERTS", ["● Sarah"])), { kind: "rebuild" });
  assert.deepEqual(diffLayout(listPage("X", ["Couldn't load: the Mac"]), listPage("X", ["a"])), { kind: "rebuild" });
});

test("a different page shape or menu is a rebuild", () => {
  const a = listPage("A", ["a"]);
  const moved = { ...a, listObject: [{ ...a.listObject[0], yPosition: 40 }] };
  assert.deepEqual(diffLayout(a, moved), { kind: "rebuild" });
  assert.deepEqual(diffLayout(a, { ...a, menuObject: { menuItems: [] } }), { kind: "rebuild" });
  assert.deepEqual(diffLayout("", a), { kind: "rebuild" });
  const three = (s: string) => ({ containerTotalNum: 3, textObject: [1, 2, 3].map((i) => ({ containerID: i, containerName: `t${i}`, content: s })) });
  assert.deepEqual(diffLayout(three("x"), three("y")), { kind: "rebuild" });
});
