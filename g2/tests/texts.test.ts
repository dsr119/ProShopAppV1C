import { test } from "node:test";
import assert from "node:assert/strict";
import { chatLabel, convoText, replyActions, sendText, shortWhen, unreadChats, type Chat, type Conversation } from "../src/texts.ts";

const NOW = new Date("2026-12-24T19:00:00Z");   // 2 PM in New York
const bytes = (s: string) => new TextEncoder().encode(s).length;
const chat = (o: Partial<Chat> = {}): Chat => ({ id: "n:Mike", name: "Mike Jones", group: false, canReply: true, unread: 1,
  last: { me: false, from: "Mike Jones", text: "Can I pick up my ball tonight around six, or is tomorrow better for you guys?", at: "2026-12-24T18:14:00Z" }, ...o });

test("a conversation line: unread mark, name, when, and the latest words, under the glasses' 63 bytes", () => {
  const l = chatLabel(chat(), NOW);
  assert.match(l, /^● Mike Jones · 1:14p: Can I pick up/);
  assert.ok(bytes(l) <= 63, l);
  assert.match(chatLabel(chat({ unread: 0, last: { me: true, from: "Me", text: "ok", at: "2026-12-22T18:14:00Z" } }), NOW), /^Mike Jones · Tue: You: ok$/);
  assert.equal(shortWhen("2026-11-02T18:00:00Z", NOW), "11/2");
  assert.equal(unreadChats([chat(), chat({ unread: 0 })]), 1);
  assert.equal(unreadChats(null), null);
});

const convo: Conversation = { id: "n:Mike", name: "Mike Jones", group: false, canReply: true, texts: [
  { me: false, from: "Mike Jones", text: "Is my ball done?", at: "" },
  { me: true, from: "Me", text: "Tomorrow", at: "" },
  { me: false, from: "Mike Jones", text: "Can I get it at 5?", at: "" },
] };

test("the conversation box keeps the newest texts and drops the oldest that don't fit", () => {
  assert.equal(convoText(convo), "Mike: Is my ball done?\nMe: Tomorrow\nMike: Can I get it at 5?");
  const short = convoText(convo, 40);
  assert.ok(short.endsWith("Me: Tomorrow\nMike: Can I get it at 5?"));
  assert.ok(!short.includes("Is my ball"));
});

test("the list: three ideas, say my own, new ideas, the whole thing; groups can't be answered", () => {
  assert.deepEqual(replyActions(convo, null).map((a) => a.label), ["EDITH is thinking of replies…", "Say my own reply", "No reply needed", "Whole conversation"]);
  const acts = replyActions(convo, ["Yes, 5 works", "Make it 6?", "I'll let you know"]);
  assert.deepEqual(acts.map((a) => a.label), ['"Yes, 5 works"', '"Make it 6?"', '"I\'ll let you know"', "Say my own reply", "Three different ideas", "No reply needed", "Whole conversation"]);
  // Doug wrote last: nothing to settle.
  const mine = { ...convo, texts: [...convo.texts, { me: true, from: "Me", text: "ok", at: new Date().toISOString() }] };
  assert.equal(replyActions(mine, []).some((a) => a.settle), false);
  assert.equal(acts[0].reply, "Yes, 5 works");
  assert.ok(acts.every((a) => bytes(a.label) <= 63));
  assert.match(replyActions(convo, [], "the Mac isn't answering")[0].label, /^No ideas: the Mac/);
  assert.equal(replyActions({ ...convo, group: true, canReply: false }, []).some((a) => a.say || a.reply), false);
});

test("the send page always shows who and the exact words before the press", () => {
  assert.equal(sendText("ready", "Mike Jones", "Yes, 5 works"), 'To Mike Jones:\n"Yes, 5 works"\n\nPress: SEND · Hold: say your own · Double: cancel');
  assert.match(sendText("error", "Mike Jones", "Yes", "that reply is out of date"), /NOT SENT: that reply is out of date/);
  assert.match(sendText("sent", "Mike Jones", "Yes"), /^Sent to Mike Jones/);
});
