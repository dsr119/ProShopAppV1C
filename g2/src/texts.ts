// The Texts app: Doug's latest conversations from iMessage on the Mac mini.
// Open one to read it, then scroll to one of EDITH's three reply ideas (or
// "Say my own") and press. Nothing goes out until the exact words are on
// screen and Doug presses Send. Pure helpers: no SDK or network here.
import { fitItem } from "./shop.ts";

export interface ChatText { me: boolean; from: string; text: string; at: string }
export interface Chat { id: string; name: string; group: boolean; canReply: boolean; unread: number; last: ChatText;
  shop?: boolean;                 // the number is a shop customer's (from the Mac)
  waitingSince?: string | null;   // when the texts Doug hasn't answered began
}
export interface Conversation { id: string; name: string; group: boolean; canReply: boolean; texts: ChatText[]; stale?: boolean }

/** What a press on the conversation's list does. */
export type ReplyAction = { label: string; reply?: string; say?: true; more?: true; all?: true; settle?: true };

const TZ = "America/New_York";
const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

/** "2:14p", "Tue", or "12/3": short, for a list line. */
export function shortWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (day(d) === day(now)) {
    return d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M$/, (_m, x: string) => x.toLowerCase());
  }
  if (now.getTime() - d.getTime() < 6 * 86400000) return d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" });
  return d.toLocaleDateString("en-US", { timeZone: TZ, month: "numeric", day: "numeric" });
}

/** "● Mike Jones · 2:14p: Can I pick it up at 5?" ("●" when unread, "You:" when Doug wrote last). */
export function chatLabel(c: Chat, now = new Date()): string {
  const said = `${c.last.me ? "You: " : ""}${c.last.text}`;
  return fitItem(`${c.unread ? "● " : ""}${c.name} · ${shortWhen(c.last.at, now)}: ${said}`);
}

export function chatsTitle(chats: Chat[] | null): string {
  const unread = chats ? chats.filter((c) => c.unread).length : 0;
  return `TEXTS${unread ? ` · ${unread} unread` : ""} · press to open · double: back`;
}

/**
 * The conversation box: the latest texts, newest at the bottom, as many as
 * fit in `max` characters (the oldest one shown may be cut at the front).
 */
export function convoText(c: Conversation, max = 260): string {
  const lines = c.texts.map((t) => `${t.me ? "Me" : t.from.split(" ")[0]}: ${t.text.replace(/\s+/g, " ").trim()}`);
  const out: string[] = [];
  let room = max;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.length + 1 <= room) { out.unshift(l); room -= l.length + 1; continue; }
    if (room > 30 || !out.length) out.unshift(`…${l.slice(-(Math.max(room, 30) - 2))}`);
    break;
  }
  return out.join("\n") || "No texts";
}

/** The whole conversation, for the "Whole conversation" page. */
export function convoAll(c: Conversation, now = new Date()): string {
  return [c.name, ...c.texts.map((t) => `${t.me ? "Me" : t.from} · ${shortWhen(t.at, now)}\n${t.text}`)].join("\n\n");
}

/** The list under a conversation: the three ideas, then say my own, more ideas, the whole thing. */
export function replyActions(c: Conversation, replies: string[] | null, error = ""): ReplyAction[] {
  const all: ReplyAction = { label: "Whole conversation", all: true };
  if (!c.canReply) return [{ label: "Group: you can't reply here yet", all: true }, all];
  const ideas: ReplyAction[] = replies === null
    ? [{ label: "EDITH is thinking of replies…" }]
    : replies.length ? replies.map((r) => ({ label: fitItem(`"${r}"`), reply: r }))
    : [{ label: error ? fitItem(`No ideas: ${error}`) : "No reply ideas", more: true }];
  // When they wrote last, Doug can say it needs no answer (it leaves Alerts).
  // "Say my own reply" is always first, so the row under his finger never moves when the ideas arrive.
  const theyWroteLast = c.texts.length > 0 && !c.texts.at(-1)!.me;
  return [{ label: "Say my own reply", say: true }, ...ideas, ...(replies?.length ? [{ label: "Three different ideas", more: true } as ReplyAction] : []),
    ...(theyWroteLast ? [{ label: "No reply needed", settle: true } as ReplyAction] : []), all];
}

export type SendStep = "listening" | "hearing" | "drafting" | "ready" | "sending" | "sent" | "error";

/** The send page: who, the exact words, and what a press does. */
export function sendText(step: SendStep, name: string, text: string, note = "", holdToTalk = false): string {
  const to = `To ${name}:`;
  switch (step) {
    case "listening": return `${to}\n\n● Listening… ${holdToTalk ? "release" : "press"} when done`;
    case "hearing": return `${to}\n\nHearing that…`;
    case "drafting": return `${to}\n"${text}"\n\nGetting it ready…`;
    case "ready": return `${to}\n"${text}"\n\nPress: SEND · Hold: say your own · Double: cancel`;
    case "sending": return `${to}\n"${text}"\n\nSending…`;
    case "sent": return `Sent to ${name}:\n"${text}"`;
    case "error": return `${to}${text ? `\n"${text}"` : ""}\n\nNOT SENT: ${note}\n\nPress or double: back · Hold: say it`;
  }
}

/** The hub icon's number: conversations with unread texts. */
export const unreadChats = (chats: Chat[] | null) => (chats ? chats.filter((c) => c.unread).length : null);
