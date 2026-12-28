// Network: the shop database and spec sheets (with the publishable keys their
// web apps ship; the shop database is only read, a spec sheet is saved only
// after the change is pressed to confirm), and EDITH on the Mac mini, which
// hears, answers and does the rest of the writing.
import type { Appointment, Place, Ticket } from "./shop";
import { addDays } from "./shop";
import type { MailInfo } from "./alerts";
import { demoPlaces, demoReminders, demoReminderSeen, demoAppointments, demoBoard, demoBowlers, demoChat, demoChats, demoHub, demoMail, demoReplies, demoSaveSheet, demoSheet, demoTickets, demoTodos, isDemo } from "./demo";
import type { Chat, Conversation } from "./texts";
import type { Board, Status } from "./board";
import type { ScreenWish, Todo } from "./todo";
import type { HubInfo } from "./hub";
import type { Fix, PlaceInfo, PlaceRule, ReminderItem } from "./places";
import { upgradeSnapshot, type Snapshot, type SpecSheet } from "./spec";
import { snapshotPayload } from "./spec-edit";

export const SUPABASE_URL = "https://ngghyuvykqqklztvvmld.supabase.co";
const SUPABASE_KEY = "sb_publishable_X-ZHYha1P8FPVL2rvAk-bA_CdXD8g-g";

async function rest<T>(path: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!res.ok) throw new Error(`Database said ${res.status}`);
  return res.json();
}

export async function loadAppointments(today: string, days = 3): Promise<Appointment[]> {
  if (isDemo()) return demoAppointments(today);
  return rest<Appointment[]>(
    "appointments?select=id,customer_name,phone,service,location,appt_date,appt_time,completed,notes,staff_member,paid" +
    `&deleted_at=is.null&appt_date=gte.${today}&appt_date=lte.${addDays(today, days)}` +
    "&order=appt_date.asc,appt_time.asc.nullslast&limit=200");
}

export async function loadTickets(): Promise<Ticket[]> {
  if (isDemo()) return demoTickets(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  return rest<Ticket[]>(
    "tickets?select=id,title,details,status,priority,due_date,location,assigned_to" +
    "&deleted_at=is.null&status=neq.done&order=due_date.asc.nullslast,submitted_at.asc&limit=200");
}

// ---------------------------------------------------------------------------
// Spec sheets: read-only from ProshopSpeccy, its own Supabase project. Its
// shop is in open-link mode, so the publishable key its web app ships (in the
// GitHub Pages build) can read sheets, and save a change the same way its web
// app does: save_fit_revision, which adds a revision and keeps the old ones.
// ---------------------------------------------------------------------------

export const SPECCY_URL = "https://bkvijjqhyiyfkuavmerh.supabase.co";
const SPECCY_KEY = "sb_publishable_Vba54XSri6vewRcBO8qDXQ_uinwbMOy";

async function speccy<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${SPECCY_URL}/rest/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: SPECCY_KEY, Authorization: `Bearer ${SPECCY_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = "";
    try { msg = ((await res.json()) as { message?: string }).message ?? ""; } catch { /* not JSON */ }
    throw new SpeccyError(res.status, msg);
  }
  return res.json();
}

export class SpeccyError extends Error {
  constructor(readonly status: number, readonly detail: string) {
    super(status === 409 ? "Someone changed this sheet since it was opened"
      : detail && status < 500 ? detail : `Spec sheets said ${status}`);
  }
}

export interface SpecBowler {
  id: string;
  name: string;
  phone: string | null;
  last_spec_at: string | null;
  has_specs: boolean;
}

/** Bowlers whose name has every word of the query, last names A to Z. */
export async function findBowlers(query: string): Promise<SpecBowler[]> {
  if (isDemo()) return demoBowlers(query);
  return speccy<SpecBowler[]>("rpc/search_customers", { p_query: query, p_limit: 20, p_offset: 0, p_sort: "last_name" });
}

/** A bowler's current digital sheet, or null when there isn't one. */
export async function loadSpecSheet(bowler: SpecBowler): Promise<SpecSheet | null> {
  if (isDemo()) return demoSheet(bowler);
  const fits = await speccy<Array<{ current_revision_id: string | null; lock_version: number }>>(
    `fits?select=current_revision_id,lock_version&customer_id=eq.${bowler.id}&is_primary=eq.true&limit=1`);
  const rev = fits[0]?.current_revision_id;
  if (!rev) return null;
  const rows = await speccy<Array<{ snapshot: Snapshot; created_at: string }>>(
    `fit_revisions?select=snapshot,created_at&id=eq.${rev}&limit=1`);
  if (!rows[0]) return null;
  return { name: bowler.name, snapshot: upgradeSnapshot(rows[0].snapshot), saved: rows[0].created_at.slice(0, 10),
    customerId: bowler.id, lockVersion: fits[0].lock_version };
}

/**
 * Saves a changed sheet as a new revision through ProshopSpeccy's
 * save_fit_revision (the old revision stays in its history). Refused with a
 * 409 if the sheet was changed somewhere else since it was loaded.
 */
export async function saveSpecSheet(sheet: SpecSheet, snapshot: Snapshot, note: string): Promise<{ created: boolean; lockVersion: number }> {
  if (isDemo()) return demoSaveSheet(sheet, snapshot);
  if (!sheet.customerId || sheet.lockVersion == null) throw new Error("Reopen the sheet and try again");
  const res = await speccy<{ created: boolean; lock_version: number }>("rpc/save_fit_revision", {
    p_customer_id: sheet.customerId,
    p_expected_lock_version: sheet.lockVersion,
    p_snapshot: snapshotPayload(snapshot),
    p_change_note: note.slice(0, 500),
  });
  return { created: res.created, lockVersion: res.lock_version };
}

// ---------------------------------------------------------------------------
// To-dos and "show me…": the EDITH bridge on the Mac mini at home, reached
// over Tailscale with the same glasses code as "Hey Even". The to-dos are the
// same list as Punchlist (Cloudflare D1); the bridge holds the keys.
// ---------------------------------------------------------------------------

export const EDITH_DEFAULT_URL = "http://100.125.75.56:8790";

export interface Edith { url: string; code: string }

async function edith<T>(e: Edith, path: string, body?: unknown, timeoutMs = 10000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${e.url.replace(/\/+$/, "")}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${e.code}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),   // a Mac that's off never answers at all
    });
  } catch {
    throw new Error("the Mac isn't answering. Is it on, and Tailscale too?");
  }
  const out = (await res.json().catch(() => ({}))) as T & { error?: string | { message?: string } };
  if (!res.ok) {
    const msg = typeof out.error === "string" ? out.error : out.error?.message;
    throw new Error(res.status === 401 ? "Wrong glasses code" : msg || `EDITH said ${res.status}`);
  }
  return out;
}

/** The same call for the modules that live in folders (Work Tickets). */
export const edithCall = edith;

export async function loadTodos(e: Edith): Promise<Todo[]> {
  if (isDemo()) return demoTodos(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  return (await edith<{ todos: Todo[] }>(e, "/app/todos")).todos;
}

export async function setTodoDone(e: Edith, id: number, done: boolean): Promise<void> {
  if (isDemo()) return;
  await edith(e, "/app/todos/done", { id, done });
}

// Punchlist's board: projects by column, with their tasks.
export async function loadBoard(e: Edith): Promise<Board> {
  if (isDemo()) return demoBoard(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  try {
    const out = await edith<Board>(e, "/app/board");
    return { projects: out.projects || [], tasks: out.tasks || [] };
  } catch (err) {
    // A Mac that hasn't picked up the board yet answers "No such app endpoint".
    throw /No such app endpoint/.test((err as Error).message) ? new Error("update EDITH on the Mac") : err;
  }
}

export async function moveCard(e: Edith, id: number, status: Status): Promise<void> {
  if (isDemo()) return;
  await edith(e, "/app/projects/move", { id, status });
}

export async function screenWish(e: Edith): Promise<ScreenWish> {
  if (isDemo()) return { screen: null };
  return edith<ScreenWish>(e, "/app/screen");
}

// Voice. Step 1: Whisper on the Mac turns the audio into words, nothing done
// yet. Step 2: the confirmed words go to OpenClaw, the agent behind "Hey
// Even", which keeps track of the conversation itself.
let demoHolds = 0;

// Optional extras for the bridge; an older bridge ignores them. `turn` ties the
// recording to its timing line on the Mac.
export interface ListenOptions { turn?: string }

export async function transcribe(e: Edith, audio: string, opts: ListenOptions = {}): Promise<{ heard?: string }> {
  if (isDemo()) {
    // &heard=a|b|c: the first hold hears a, the next b, and so on (the last one repeats).
    const said = (new URLSearchParams(location.search).get("heard") || "").split("|").filter(Boolean);
    const heard = said[Math.min(demoHolds++, said.length - 1)];
    return { heard: heard || "Hey EDITH, work order for Sample Bowler to plug his thumb on the NU Blue" };
  }
  return edith(e, "/app/listen", { audio, ...opts }, 20000);
}

export async function ask(e: Edith, text: string, location: Place, opts: { turn?: string } = {}): Promise<{ say?: string; done?: boolean }> {
  if (isDemo()) return { say: "Done: plug thumb on Sample Bowler's Storm NU Blue.", done: true };
  // The bridge itself answers within 22 seconds ("On it", with the rest sent to the phone).
  return edith(e, "/app/ask", { text, location, ...opts }, 35000);
}

// How long a turn took, for the Mac's bridge.log. Numbers only; fire and
// forget (an older bridge answers 404, which is fine).
export function sendTiming(e: Edith, t: Record<string, number | string>): void {
  if (isDemo() || !e.code) return;
  edith(e, "/app/timing", t, 5000).catch(() => {});
}

// The hub's home screen: API credits left, the weather where the phone is,
// and how many to-dos are open. The Mac holds the Anthropic admin key.
export async function loadHub(e: Edith, where?: { lat: number; lon: number } | null): Promise<HubInfo> {
  if (isDemo()) return demoHub();
  const q = where ? `?lat=${where.lat.toFixed(2)}&lon=${where.lon.toFixed(2)}` : "";
  return edith<HubInfo>(e, `/app/hub${q}`, undefined, 20000);
}

// ---------------------------------------------------------------------------
// Texts: iMessage on the Mac. Sending is two steps: draft (shows exactly what
// would go out, gives a one-time token) and send (only that token, once).
// ---------------------------------------------------------------------------

export async function loadChats(e: Edith): Promise<Chat[]> {
  if (isDemo()) return demoChats();
  try {
    return (await edith<{ chats: Chat[] }>(e, "/app/texts")).chats || [];
  } catch (err) {
    throw /No such app endpoint/.test((err as Error).message) ? new Error("update EDITH on the Mac") : err;
  }
}

export async function loadChat(e: Edith, id: string): Promise<Conversation> {
  if (isDemo()) return demoChat(id);
  return edith<Conversation>(e, `/app/texts/chat?id=${encodeURIComponent(id)}`);
}

export async function suggestReplies(e: Edith, id: string): Promise<string[]> {
  if (isDemo()) return demoReplies(id);
  return (await edith<{ replies: string[] }>(e, "/app/texts/suggest", { id }, 30000)).replies || [];
}

export async function draftReply(e: Edith, id: string, text: string): Promise<{ token: string; name: string; text: string }> {
  if (isDemo()) return { token: "demo", name: demoChat(id).name, text: text.replace(/\s+/g, " ").trim() };
  return edith(e, "/app/texts/draft", { id, text });
}

export async function sendReply(e: Edith, token: string): Promise<void> {
  if (isDemo()) return;
  await edith(e, "/app/texts/send", { token }, 130000);   // the first send, macOS may wait for a click on the Mac
}

// Email the Mac has sorted (read-only): the Email app and urgent ones in Alerts.
export async function loadMail(e: Edith): Promise<MailInfo> {
  if (isDemo()) return demoMail();
  try {
    const out = await edith<MailInfo>(e, "/app/mail");
    return { accounts: out.accounts ?? 0, items: out.items || [] };
  } catch (err) {
    throw /No such app endpoint/.test((err as Error).message) ? new Error("update EDITH on the Mac") : err;
  }
}

/** A copy of the glasses screen for the mirror page on the Mac (only while the mirror is on). */
export async function sendMirror(e: Edith, shot: unknown): Promise<void> {
  if (isDemo() || !e.code) return;
  await edith<{ ok?: boolean }>(e, "/app/mirror", shot, 5000);
}

// EDITH's words as the Mac's voice (macOS `say`), base64 AAC, for the AirPod.
export async function speakOnMac(e: Edith, text: string): Promise<string> {
  if (isDemo()) return "";
  return (await edith<{ audio?: string }>(e, "/app/speak", { text }, 20000)).audio || "";
}

// Places and location reminders (places.ts). The rules live on the Mac.
export async function loadPlaces(e: Edith): Promise<{ places: PlaceInfo[]; rules: PlaceRule[] }> {
  if (isDemo()) return demoPlaces();
  return edith(e, "/app/places");
}

export async function savePlace(e: Edith, fix: Fix & { name: string }): Promise<{ say: string }> {
  if (isDemo()) return { say: `Saved. ${fix.name} is where you are now, give or take 150 meters.` };
  return edith(e, "/app/places/save", fix);
}

export async function sendWhere(e: Edith, fix: Fix): Promise<{ ran: number }> {
  if (isDemo()) return { ran: 0 };
  return edith(e, "/app/where", fix);
}

export async function loadReminders(e: Edith): Promise<{ items: ReminderItem[] }> {
  if (isDemo()) return { items: demoReminders() };
  return edith(e, "/app/reminders");
}

export async function reminderSeen(e: Edith, id: number): Promise<void> {
  if (isDemo()) return demoReminderSeen(id);
  await edith(e, "/app/reminders/seen", { id });
}
