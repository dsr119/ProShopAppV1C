import { test } from "node:test";
import assert from "node:assert/strict";
import { Mirror, boxesOf, imageBase64, mirrored, type MirrorShot } from "../src/mirror.ts";

const page = {
  containerTotalNum: 3,
  textObject: [{ containerID: 1, containerName: "head", xPosition: 0, yPosition: 0, width: 576, height: 32, content: "Hi", textColor: 3, isEventCapture: 0 }],
  listObject: [{ containerID: 2, containerName: "list", xPosition: 0, yPosition: 40, width: 576, height: 200, isEventCapture: 1,
    itemContainer: { itemCount: 2, itemName: ["One", "Two"], isItemSelectBorderEn: 1 } }],
  imageObject: [{ containerID: 10, containerName: "tile0", xPosition: 0, yPosition: 100, width: 2, height: 2 }],
};

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test("boxesOf reads text, list and image boxes", () => {
  const b = boxesOf(page);
  assert.deepEqual(b.map((x) => [x.kind, x.id]), [["image", 10], ["text", 1], ["list", 2]]);
  assert.equal(b[1].content, "Hi");
  assert.equal(b[1].textColor, 3);
  assert.deepEqual(b[2].items, ["One", "Two"]);
  assert.equal(boxesOf({ textObject: [{ containerID: 1, content: "x" }] })[0].textColor, 4);
});

test("imageBase64 takes the SDK's image shapes", () => {
  assert.equal(imageBase64([0, 255]), "AP8=");
  assert.equal(imageBase64(new Uint8Array([0, 255])), "AP8=");
  assert.equal(imageBase64("AP8="), "AP8=");
  assert.equal(imageBase64(undefined), null);
});

test("nothing is sent while the mirror is off", async () => {
  const sent: MirrorShot[] = [];
  const m = new Mirror(async (s) => { sent.push(s); }, 1);
  m.newPage(page); m.text(1, "Hello", undefined);
  await tick();
  assert.equal(sent.length, 0);
});

test("updates fold into one copy, and a picture goes only once", async () => {
  const sent: MirrorShot[] = [];
  const m = new Mirror(async (s) => { sent.push(s); }, 5);
  m.setOn(true);
  m.newPage(page);
  m.text(1, "Hello", 2);
  m.image(10, [1, 2, 3, 4]);
  await tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].boxes.find((b) => b.id === 1)?.content, "Hello");
  assert.equal(sent[0].boxes.find((b) => b.id === 1)?.textColor, 2);
  assert.deepEqual(Object.keys(sent[0].images), ["10"]);
  m.select(2, 1);
  await tick();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].images, {});
  assert.equal(sent[1].boxes.find((b) => b.id === 2)?.sel, 1);
});

test("a failed copy sends its pictures again", async () => {
  let fail = true;
  const sent: MirrorShot[] = [];
  const m = new Mirror(async (s) => { if (fail) { fail = false; throw new Error("off"); } sent.push(s); }, 1);
  m.setOn(true);
  m.newPage(page);
  m.image(10, [9]);
  await tick();
  m.text(1, "again", undefined);
  await tick();
  assert.deepEqual(Object.keys(sent[0].images), ["10"]);
});

test("the sleep screen is marked asleep", () => {
  const m = new Mirror(async () => {});
  m.newPage({ textObject: [{ containerID: 9, containerName: "sleep", content: " ", isEventCapture: 1 }] });
  assert.equal(m.asleep, true);
});

test("mirrored passes every call to the glasses first", async () => {
  const calls: string[] = [];
  const fake = {
    async rebuildPageContainer() { calls.push("rebuild"); return true; },
    async textContainerUpgrade() { calls.push("text"); return true; },
    async updateImageRawData() { calls.push("image"); return "success"; },
    async createStartUpPageContainer() { calls.push("start"); return 0; },
    onEvenHubEvent(cb: (e: unknown) => void) { cb({ listEvent: { containerID: 2, currentSelectItemIndex: 1 } }); },
    async getLocalStorage(k: string) { calls.push(`get ${k}`); return "v"; },
  };
  const m = new Mirror(async () => {});
  const b = mirrored(fake, m);
  await b.rebuildPageContainer(page as never);
  await b.textContainerUpgrade({ containerID: 1, content: "New" } as never);
  let seen: unknown = null;
  b.onEvenHubEvent((e: unknown) => { seen = e; });
  assert.equal(await b.getLocalStorage("x"), "v");
  assert.deepEqual(calls, ["rebuild", "text", "get x"]);
  assert.equal(m.boxes.find((x) => x.id === 1)?.content, "New");
  assert.equal(m.boxes.find((x) => x.id === 2)?.sel, 1);
  assert.ok(seen);
});
