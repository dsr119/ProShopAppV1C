// Work Tickets' types and the text the glasses show. The Mac (edith-agent
// src/work-tickets.mjs) reads the helpdesk email and builds the list; nothing
// here parses email any more.

export type TicketState = "Open" | "In Progress" | "Awaiting Reply" | "Closed";

export interface Note {
  author: string;
  date: string; // as written in the email
  text: string;
}

export interface Ticket {
  id: number;
  title: string;
  state: TicketState;
  requester: string | null;
  type: string | null;
  mine: boolean; // I've been sent updates on it, so I'm on it
  note: Note | null;
  opened: string; // date of the first email seen
  updated: string; // date of the newest email
  done: boolean;
}

// ---------------------------------------------------------------------------
// Glasses text. List items hold 63 bytes (fitItem in ../shop); a text page about 1,000.
// ---------------------------------------------------------------------------

export const ITEM_MAX = 64;

export function clip(s: string, max = ITEM_MAX): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length <= max ? one : `${one.slice(0, max - 1)}…`;
}

export function fitPage(text: string, max = 950): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Some tickets carry student usernames and passwords. The Mac already hides
 * the value after "password", "passcode", "pw" or "pin"; this does it again
 * on the glasses. Best effort: a password written any other way gets through.
 */
export function maskSecrets(text: string): string {
  return String(text ?? "").replace(/\b(passwords?|passcodes?|pw|pins?)(\s*(?:is\b\s*|[:=]\s*))(?!••••)\S+/gi, "$1$2••••");
}

const STATE_TAG: Record<TicketState, string> = { Open: "new", "In Progress": "", "Awaiting Reply": "waiting", Closed: "closed" };

/** "Ann Levandoski" -> "A. Levandoski", to leave room for the title. */
export function shortName(name: string | null): string {
  if (!name) return "";
  if (name.includes("@")) return name.split("@")[0];
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? parts[0] : `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

export function rowLabel(t: Ticket): string {
  const tag = STATE_TAG[t.state];
  const who = shortName(t.requester);
  return clip(`${t.id} ${maskSecrets(t.title)}${who ? ` · ${who}` : ""}${tag ? ` · ${tag}` : ""}`);
}

/** "Wed, 04 Nov 2026 08:38:54 (UTC -05:00)" -> "Nov 4 8:38a"; anything else as written. */
export function noteDate(s: string): string {
  const m = s.match(/(\d{1,2}) (\w{3}) \d{4} (\d{2}):(\d{2})/);
  if (!m) return s;
  const h = Number(m[3]);
  return `${m[2]} ${Number(m[1])} ${h % 12 || 12}:${m[4]}${h < 12 ? "a" : "p"}`;
}

export function detailText(t: Ticket): string {
  const head = `#${t.id} ${maskSecrets(t.title)}\n${t.requester ?? "?"} · ${t.state}${t.mine ? "" : " · unassigned"}`;
  const note = t.note ? `\n\n${t.note.author}, ${noteDate(t.note.date)}:\n${maskSecrets(t.note.text)}` : "";
  // About 7 lines fit above the action button.
  return fitPage(head + note, 330);
}

/** "2:10p" in New York, for "updated" and "from" times. */
export function shortTime(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const s = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  return s.replace(/ ?([AP])M$/i, (_m, x: string) => x.toLowerCase());
}
