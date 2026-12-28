// Made-up rows for trying the app in the simulator without the shop's data:
// open http://localhost:5173/?demo
// Add &heard=pull+up+the+spec+sheet+for+sample to make "what EDITH heard" that
// (several, split by |, are heard one per hold).
import type { Appointment, Ticket } from "./shop";
import { addDays } from "./shop";
import type { SpecBowler } from "./api";
import type { SpecSheet } from "./spec";
import type { Todo } from "./todo";
import type { Board, Card, Status } from "./board";
import type { HubInfo } from "./hub";
import type { PlaceInfo, PlaceRule, ReminderItem } from "./places";
import type { Chat, ChatText, Conversation } from "./texts";
import type { MailInfo } from "./alerts";

export const isDemo = () => typeof location !== "undefined" && /[?&]demo\b/.test(location.search);

export function demoAppointments(today: string): Appointment[] {
  const a = (id: string, day: string, time: string | null, customer_name: string, service: string, location = "Valley"): Appointment =>
    ({ id, customer_name, phone: "555-555-0100", service, location, appt_date: day, appt_time: time, completed: false, notes: null });
  return [
    a("1", today, "16:00:00", "Sample Bowler", "Conventional drill, Storm Phaze 6"),
    a("2", today, "18:30:00", "Test Customer", "Fitting, new span"),
    a("3", addDays(today, 1), "17:00:00", "Another Bowler", "Plug and redrill"),
    a("4", addDays(today, 2), null, "Weekend Bowler", "Resurface", "South Side"),
  ];
}

export function demoTickets(today: string): Ticket[] {
  const t = (id: string, title: string, priority: string, due_date: string | null): Ticket =>
    ({ id, title, details: null, status: "new", priority, due_date, location: "Valley", assigned_to: null });
  return [
    t("a", "Sample Bowler: Plug thumb, NU Blue", "high", today),
    t("b", "Lane 7 ball return jams", "urgent", null),
    t("c", "Test Customer: Bake and resurface Identity", "normal", addDays(today, 4)),
  ];
}

// Two made-up bowlers with spec sheets: say "spec sheet for Sample Bowler".
const DEMO_BOWLERS: SpecBowler[] = [
  { id: "s1", name: "Sample Bowler", phone: "555-555-0100", last_spec_at: "2026-10-30", has_specs: true },
  { id: "s2", name: "Sample Lefty", phone: "555-555-0101", last_spec_at: "2026-09-12", has_specs: true },
];

export function demoBowlers(query: string): SpecBowler[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return DEMO_BOWLERS.filter((b) => words.every((w) => b.name.toLowerCase().includes(w)));
}

const n = (entered: string, dir?: string) => ({ entered, ...(dir ? { dir } : {}) });

// Changes saved in demo mode stay until the app is closed; nothing leaves the phone.
const demoSaved = new Map<string, { snapshot: SpecSheet["snapshot"]; lockVersion: number }>();

export function demoSaveSheet(sheet: SpecSheet, snapshot: SpecSheet["snapshot"]): { created: boolean; lockVersion: number } {
  const id = sheet.customerId ?? "";
  const lockVersion = (sheet.lockVersion ?? 0) + 1;
  demoSaved.set(id, { snapshot, lockVersion });
  return { created: true, lockVersion };
}

export function demoSheet(b: SpecBowler): SpecSheet {
  const saved = demoSaved.get(b.id);
  if (saved) return { ...demoSheetAsMade(b), snapshot: saved.snapshot, lockVersion: saved.lockVersion, saved: new Date().toISOString().slice(0, 10) };
  return demoSheetAsMade(b);
}

function demoSheetAsMade(b: SpecBowler): SpecSheet {
  const lefty = b.id === "s2";
  return {
    customerId: b.id,
    lockVersion: 1,
    name: b.name,
    saved: b.last_spec_at,
    snapshot: {
      hand: lefty ? "left" : "right", thumb_mode: "fingertip", play_style: "one_handed",
      finger_grips: "grips", grip_type: "vaccu",
      middle_grip_brand: "Turbo", ring_grip_brand: "Turbo", middle_inserts: "Oval No Mesh", ring_inserts: "Oval No Mesh",
      middle_grip_size: { entered: "25/32", n: 25, d: 32 }, ring_grip_size: { entered: "47/64", n: 47, d: 64 },
      middle_hole: n("31/32"), ring_hole: n("31/32"),
      middle_fr_pitch: n("5/16", "reverse"), middle_lateral_pitch: n("5/16", "left"),
      ring_fr_pitch: n("5/16", "reverse"), ring_lateral_pitch: n("7/16", "right"),
      bridge: n("1/4"),
      span_type: "cut_to_cut",
      middle_cut_to_cut: n("4 15/32"), ring_cut_to_cut: n("4 9/16"),
      middle_full_span: n("5 1/8"), ring_full_span: n("5 3/16"),
      middle_cut_to_outer: lefty ? n("4 13/16") : null, ring_cut_to_outer: lefty ? n("4 7/8") : null,
      thumb_od: n("1 1/4"), thumb_hole: null, thumb_insert_type: "Thumb Slug",
      thumb_fr_pitch: n("1/8", "forward"), thumb_lateral_pitch: n("1/8", "right"),
    },
  };
}

// Made-up to-dos: overdue, today, coming up, no date, one done today.
export function demoTodos(today: string): Todo[] {
  const t = (id: number, title: string, due: string | null, o: Partial<Todo> = {}): Todo =>
    ({ id, uid: `d${id}`, title, notes: "", due, time: null, important: false, tags: [], project: null, done: false, ...o });
  return [
    t(1, "Order thumb tape", addDays(today, -1), { important: true, tags: ["shop"] }),
    t(2, "Call Sample Bowler about his Phaze", today, { notes: "Ball is drilled, wants it Friday" }),
    t(3, "Swap the SSD in the front PC", addDays(today, 3), { project: "Shop PC refresh" }),
    t(4, "Renew the website domain", null),
    t(5, "Restock grips", today, { done: true }),
  ];
}

// A made-up board, about as full as a real one.
export function demoBoard(today: string): Board {
  let n = 100;
  const task = (title: string, project: string, done = false): Todo =>
    ({ id: n++, uid: `t${n}`, title, notes: "", due: null, time: null, important: false, tags: [], project, done });
  const card = (id: number, title: string, status: Status, o: Partial<Card> = {}): Card =>
    ({ id, uid: `p${id}`, title, notes: "", due: null, status, tags: [], tasks: [], ...o });
  return {
    projects: [
      card(1, "Glasses to-do board", "backlog"),
      card(2, "Lane machine service", "backlog", { tags: ["shop"] }),
      card(3, "Shop website refresh", "todo", { due: addDays(today, 4), tasks: [task("Add a search box", "Shop website refresh"), task("New photos", "Shop website refresh", true)] }),
      card(4, "Helpdesk project", "todo", { tags: ["work"] }),
      card(5, "Swap the front PC's SSD", "todo"),
      card(6, "League night signup app", "todo", { notes: "Sheet for the winter league, text reminders" }),
      card(7, "Pro shop sign", "todo"),
      card(8, "Clean the garage", "doing", { tasks: [task("Shoes and bags", "Clean the garage"), task("Throw out the trash", "Clean the garage")] }),
      card(9, "Ball inventory count", "done"),
    ],
    tasks: [],
  };
}

export function demoHub(): HubInfo {
  return {
    credits: { ready: true, left: 31.42, topUp: 50, since: "2026-12-01", spentSince: 18.58, spentMonth: 18.58,
      asOf: new Date(Date.now() - 5 * 3600_000).toISOString() },
    weather: { temp: 34, sky: "Cloudy", high: 38, low: 27, rain: 30 },
    todosOpen: 5,
  };
}

// Made-up texts. Sending in demo mode goes nowhere.
const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const DEMO_CONVOS: Conversation[] = [
  { id: "n:Sample Bowler", name: "Sample Bowler", group: false, canReply: true, texts: [
    { me: false, from: "Sample Bowler", text: "Hey is my Phaze drilled yet?", at: minsAgo(190) },
    { me: true, from: "Me", text: "Drilling it this afternoon", at: minsAgo(180) },
    { me: false, from: "Sample Bowler", text: "Awesome. Can I pick it up tonight around 6?", at: minsAgo(4) },
  ] },
  { id: "n:Test Customer", name: "Test Customer", group: false, canReply: true, texts: [
    { me: false, from: "Test Customer", text: "Thanks for squeezing me in today", at: minsAgo(60 * 26) },
  ] },
  { id: "g1", name: "League Night", group: true, canReply: false, texts: [
    { me: false, from: "Another Bowler", text: "Who's bringing the scoresheets?", at: minsAgo(80) },
    { me: true, from: "Me", text: "I've got them", at: minsAgo(70) },
  ] },
];

// About 25 seconds after the app opens, a new text comes in, to try the pop-up.
const OPENED = Date.now();
const LATE: Conversation = { id: "n:Another Bowler", name: "Another Bowler", group: false, canReply: true, texts: [
  { me: false, from: "Another Bowler", text: "Are you guys open tomorrow? Need my thumb plugged", at: "" },
] };

export function demoChats(): Chat[] {
  if (Date.now() - OPENED > 25000 && !DEMO_CONVOS.includes(LATE)) {
    LATE.texts[0].at = new Date().toISOString();
    DEMO_CONVOS.push(LATE);
  }
  return DEMO_CONVOS.map((c) => {
    const last = c.texts.at(-1) as ChatText;
    const waiting = c.group || last.me ? null : last.at;
    return { id: c.id, name: c.name, group: c.group, canReply: c.canReply, unread: c.id === "n:Sample Bowler" || c === LATE ? 1 : 0, last,
      shop: c.id !== "g1", waitingSince: waiting };
  }).sort((a, b) => b.last.at.localeCompare(a.last.at));
}

export function demoChat(id: string): Conversation {
  return DEMO_CONVOS.find((c) => c.id === id) || DEMO_CONVOS[0];
}

export async function demoReplies(id: string): Promise<string[]> {
  await new Promise((r) => setTimeout(r, 1200));
  return id === "n:Sample Bowler"
    ? ["Yep, it'll be ready by 6", "Can you make it 7 instead?", "I'll text you when it's done"]
    : ["Anytime!", "Glad we could fit you in", "See you next week"];
}

// Made-up email: one urgent, one not.
export function demoMail(): MailInfo {
  return { accounts: 1, items: [
    { n: 12, from: "Ball Supplier", subject: "Order 4471 delayed", summary: "Your Storm order is delayed to Monday; reply if you want to cancel", urgent: true, at: minsAgo(40) },
    { n: 11, from: "League Secretary", subject: "Winter league sheet", summary: "Sign-up sheet for the winter league attached", urgent: false, at: minsAgo(200) },
  ] };
}

// Places: one place, and a reminder that goes off 40 seconds after opening.
const demoStart = Date.now();
const demoGone = new Set<number>();
export function demoPlaces(): { places: PlaceInfo[]; rules: PlaceRule[] } {
  const link = (ev: string) => `http://100.125.75.56:8790/at/${"0".repeat(48)}/${ev}/1`;
  return {
    places: [{ id: 1, name: "Main building", saved: true, shortcut: { arrive: new Date(demoStart).toISOString(), leave: null }, links: { arrive: link("arrive"), leave: link("leave") } }],
    rules: [{ id: 1, text: "every time you get to Main building, I'll email you what you did on tickets.", paused: false },
      { id: 2, text: 'next time you get to Main building, I\'ll remind you: "Grab the projector".', paused: false }],
  };
}
export function demoReminders(): ReminderItem[] {
  const at = demoStart + 40_000;
  if (Date.now() < at || demoGone.has(7)) return [];
  return [{ id: 7, kind: "remind", place: "Main building", event: "arrive", text: "Grab the projector", at: new Date(at).toISOString() }];
}
export function demoReminderSeen(id: number) { demoGone.add(id); }
