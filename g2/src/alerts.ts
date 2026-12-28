// Alerts: one list of what needs Doug, the glasses' notifications and
// bulletin board in one. New texts, texts he hasn't answered (shop customers
// sooner), urgent email, the next appointment, to-dos due today or late.
// Press one to go to it: a text opens the conversation, ready to reply.
// Pure helpers (no SDK, no network), so the tests run them as-is.
import { apptDetail, clip, fitItem, inHouse, shortTime, type Appointment, type Place } from "./shop.ts";
import type { Chat } from "./texts.ts";
import type { Todo } from "./todo.ts";
import { reminderLabel, type ReminderItem } from "./places.ts";

export interface MailItem { n: number; from: string; subject: string; summary: string; urgent: boolean; account?: string; at: string }
export interface MailInfo { accounts: number; items: MailItem[] }

export type AlertKind = "text" | "waiting" | "mail" | "appt" | "todo" | "place";

export interface Alert {
  key: string;
  kind: AlertKind;
  label: string;            // the list line (fits a list item)
  rank: number;             // lower comes first
  chatId?: string;
  todo?: Todo;
  mail?: MailItem;
  detail?: string;          // for appointments: the details page
  reminder?: ReminderItem;  // a place reminder that went off
}

/** What Doug has already dealt with on the glasses, kept on the phone. */
export interface Seen {
  texts: Record<string, string>;    // chat id -> the newest text's time when he opened it
  settled: Record<string, string>;  // chat id -> the waiting text's time he said needs no reply
}

export const noSeen = (): Seen => ({ texts: {}, settled: {} });

export function readSeen(json: string | null | undefined): Seen {
  try {
    const s = JSON.parse(json || "{}");
    return { texts: typeof s.texts === "object" && s.texts ? s.texts : {}, settled: typeof s.settled === "object" && s.settled ? s.settled : {} };
  } catch { return noSeen(); }
}

/** Only the newest 60 of each, so the phone's storage stays small. */
export function trimSeen(s: Seen): Seen {
  const keep = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 60));
  return { texts: keep(s.texts), settled: keep(s.settled) };
}

export interface WaitRules { shopMinutes: number; otherMinutes: number; maxDays: number }
export const WAIT: WaitRules = { shopMinutes: 60, otherMinutes: 240, maxDays: 3 };

/** The chats with "unread" cleared for the ones opened on the glasses since their newest text. */
export const applySeen = (chats: Chat[], seen: Seen): Chat[] =>
  chats.map((c) => ((seen.texts[c.id] || "") >= c.last.at && c.unread ? { ...c, unread: 0 } : c));

/** Unread in Messages and not opened on the glasses since the newest text came in. */
export const isNew = (c: Chat, seen: Seen) => !c.last.me && c.unread > 0 && (seen.texts[c.id] || "") < c.last.at;

/** Doug hasn't answered, long enough ago to bring up, and he didn't say it needs no reply. */
export function waitingFor(c: Chat, seen: Seen, now: Date, rules = WAIT): number | null {
  if (!c.canReply || !c.waitingSince || c.last.me) return null;
  if ((seen.settled[c.id] || "") >= c.waitingSince) return null;
  const mins = (now.getTime() - new Date(c.waitingSince).getTime()) / 60000;
  const after = c.shop ? rules.shopMinutes : rules.otherMinutes;
  if (mins < after || mins > rules.maxDays * 1440) return null;
  return mins;
}

/** "45m", "3h", "2d". */
export function ago(mins: number): string {
  if (mins < 60) return `${Math.max(1, Math.round(mins))}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  return `${Math.floor(mins / 1440)}d`;
}

const first = (name: string) => (/^[+\d(]/.test(name) ? name : name.split(" ")[0]);

export function buildAlerts(p: {
  chats: Chat[] | null; seen: Seen; todos: Todo[] | null; appts: Appointment[]; place: Place;
  mail: MailInfo | null; now: Date; today: string; nowTime: string; rules?: WaitRules; reminders?: ReminderItem[];
}): Alert[] {
  const out: Alert[] = [];
  for (const r of p.reminders || []) {
    out.push({ key: `r:${r.id}`, kind: "place", rank: 1.5, reminder: r, label: fitItem(reminderLabel(r)) });
  }
  for (const c of p.chats || []) {
    const shop = c.shop ? "Shop · " : "";
    const said = clip(c.last.text, 60);
    if (isNew(c, p.seen)) {
      out.push({ key: `t:${c.id}:${c.last.at}`, kind: "text", rank: c.shop ? 0 : 1, chatId: c.id,
        label: fitItem(`● ${shop}${first(c.name)}: ${said}`) });
      continue;
    }
    const mins = waitingFor(c, p.seen, p.now, p.rules);
    if (mins != null) {
      out.push({ key: `w:${c.id}:${c.waitingSince}`, kind: "waiting", rank: c.shop ? 2 : 7, chatId: c.id,
        label: fitItem(`Reply? ${ago(mins)} · ${shop}${first(c.name)}: ${said}`) });
    }
  }
  for (const m of p.mail?.items || []) {
    if (!m.urgent || p.now.getTime() - new Date(m.at).getTime() > 86400000) continue;
    out.push({ key: `m:${m.n}`, kind: "mail", rank: 3, mail: m, label: fitItem(`Email · ${m.from}: ${m.summary || m.subject}`) });
  }
  // The next booking today in this house, from an hour ago on.
  const next = p.appts.filter((a) => a.appt_date === p.today && !a.completed && inHouse(a.location, p.place)
    && !!a.appt_time && a.appt_time >= hourBefore(p.nowTime))
    .sort((a, b) => (a.appt_time || "").localeCompare(b.appt_time || ""))[0];
  if (next) {
    out.push({ key: `a:${next.id}`, kind: "appt", rank: 4, detail: apptDetail(next, p.today),
      label: fitItem(`Next ${shortTime(next.appt_time)} · ${next.customer_name}: ${next.service}`) });
  }
  for (const t of p.todos || []) {
    if (t.done || !t.due || t.due > p.today) continue;
    const late = t.due < p.today;
    out.push({ key: `d:${t.id}`, kind: "todo", rank: late ? 5 : 6, todo: t, label: fitItem(`${late ? "Late" : "Today"} · ${t.title}`) });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/** "16:05:00" -> "15:05:00" (never before midnight). */
function hourBefore(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const x = Math.max(0, h * 60 + m - 60);
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}:00`;
}

/** "HH:MM:SS" in the shop's time zone. */
export const shopNowTime = (now = new Date()) =>
  now.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function alertsTitle(alerts: Alert[]): string {
  return alerts.length ? `ALERTS · ${alerts.length} · press to open · double: back` : "ALERTS · double: back";
}

/** Texts that came in since the last look: the pop-up shows the newest. Groups pop up too (read-only). */
export function newArrivals(chats: Chat[], since: string, seen: Seen): Chat[] {
  return chats.filter((c) => !c.last.me && c.last.at > since && isNew(c, seen)).sort((a, b) => b.last.at.localeCompare(a.last.at));
}

/** The newest text's time, or "" for none. */
export const newestAt = (chats: Chat[] | null) => (chats || []).reduce((m, c) => (c.last.at > m ? c.last.at : m), "");

/** The pop-up: who, what they said (cut to fit), and what a press does. */
export function noticeText(c: Chat): string {
  const words = clip(c.last.text, 150);
  const who = `${c.shop ? "Shop text" : "New text"} · ${c.name}`;
  const time = new Date(c.last.at).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  return `${who} · ${time}\n"${words}"\n${c.canReply ? "Press: reply · Double: later" : "Press: read · Double: later"}`;
}

/** The Email app's list: one line each, urgent marked. */
export function mailLabel(m: MailItem): string {
  return fitItem(`${m.urgent ? "! " : ""}${m.from}: ${m.summary || m.subject}`);
}

export function mailDetail(m: MailItem): string {
  const when = new Date(m.at).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
  return [`${m.urgent ? "URGENT · " : ""}${m.from} · ${when}`, m.subject, "", m.summary,
    "", `Hold and say "read email ${m.n}" for more.`].join("\n");
}
