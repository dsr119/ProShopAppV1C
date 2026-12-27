// Work Tickets' screen state as pure functions, so the tests can check it:
// the title line, what the list says when it's empty, the hub's count, the
// phone's status line, and taking a ticket off the list (and putting it back
// when the Mac refuses).
import type { WorkList } from "./api";
import { clip, shortTime, type Ticket } from "./tickets.ts";

export const NOT_CONNECTED = "Not connected yet: run edith work connect on the Mac";

export interface WorkView {
  hasCode: boolean;          // the glasses code for the Mac is set on the phone
  list: WorkList | null;     // the last list the Mac sent
  loading: boolean;
  offline: boolean;          // the last try to reach the Mac failed
  message: string;           // what just happened ("✓ #2090 checked off")
}

/** Right of the title: what just happened, else how fresh the list is. */
export function statusText(v: WorkView): string {
  if (v.message) return v.message;
  if (!v.hasCode) return "";
  const at = shortTime(v.list?.at);
  if (v.offline) return at ? `offline · ${at}` : "offline";
  if (v.loading && !v.list) return "loading…";
  if (v.list?.stale) return at ? `from ${at}` : "old list";
  return at;
}

export function titleText(v: WorkView): string {
  return clip(`WORK TICKETS · ${v.list?.connected ? v.list.mine.length : 0} mine   ${statusText(v)}`, 70);
}

/** A long sentence as list rows of up to ~58 characters, by words. */
export function wrapRows(text: string, max = 58): string[] {
  const rows: string[] = [];
  let cur = "";
  for (const w of text.replace(/\s+/g, " ").trim().split(" ")) {
    if (cur && (cur + " " + w).length > max) { rows.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) rows.push(cur);
  return rows.length ? rows : [""];
}

/** What the list shows when there are no tickets to show. */
export function emptyRows(v: WorkView): string[] {
  if (!v.hasCode) return ["Set the glasses code on your phone"];
  if (!v.list) return v.offline ? ["Mac offline: press to try again"] : ["Loading…"];
  if (!v.list.connected) return wrapRows(v.list.problem || NOT_CONNECTED);
  return ["Nothing open. Nice."];
}

/** A line above the tickets when the Mac has something to say (mail in Spam). */
export function problemRows(v: WorkView): string[] {
  return v.list?.connected && v.list.problem && !v.list.stale ? wrapRows(`! ${v.list.problem}`) : [];
}

/** For the hub's list: "3 mine · 2 new", or why there's nothing. */
export function summaryText(v: WorkView): string {
  if (!v.hasCode) return "set up on phone";
  if (!v.list) return v.offline ? "offline" : "";
  if (!v.list.connected) return "set up on the Mac";
  return `${v.list.mine.length} mine${v.list.queue.length ? ` · ${v.list.queue.length} new` : ""}`;
}

/** The one status line on the phone page. No ticket text, just counts. */
export function phoneLine(v: WorkView): string {
  if (!v.hasCode) return "Set the glasses code above first.";
  if (!v.list) return v.offline ? "The Mac isn't answering." : "Loading…";
  if (!v.list.connected) return v.list.problem || NOT_CONNECTED;
  const at = shortTime(v.list.at);
  return `Connected: ${v.list.mine.length} mine, ${v.list.queue.length} new.${at ? ` Updated ${at}.` : ""}` +
    `${v.list.stale || v.offline ? " (Showing an older list.)" : ""}${v.list.problem && !v.list.stale ? ` ${v.list.problem}.` : ""}`;
}

export interface Taken { list: WorkList; ticket: Ticket; where: "mine" | "queue"; index: number }

/** The list without one ticket, and where it was, to put it back. */
export function takeOff(list: WorkList, id: number): Taken | null {
  for (const where of ["mine", "queue"] as const) {
    const index = list[where].findIndex((t) => t.id === id);
    if (index >= 0) {
      const ticket = list[where][index];
      return { list: { ...list, [where]: list[where].filter((_, i) => i !== index) }, ticket, where, index };
    }
  }
  return null;
}

/** Puts a ticket back where it was (unless a newer list already has it). */
export function putBack(list: WorkList, taken: Taken): WorkList {
  if (list.mine.some((t) => t.id === taken.ticket.id) || list.queue.some((t) => t.id === taken.ticket.id)) return list;
  const rows = [...list[taken.where]];
  rows.splice(Math.min(taken.index, rows.length), 0, taken.ticket);
  return { ...list, [taken.where]: rows };
}
