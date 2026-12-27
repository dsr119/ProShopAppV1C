// Made-up tickets for trying Work Tickets in the simulator with no Mac and no
// network: open http://localhost:5173/?demo (add &checkfail to see a
// check-off the Mac refuses). No real tickets or names: this repo is public.
// The real list is built on the Mac (edith-agent src/work-tickets.mjs).
import type { WorkList } from "./api";
import type { Ticket, TicketState } from "./tickets";

export const isDemo = () => typeof location !== "undefined" && /[?&]demo\b/.test(location.search);

interface Fake { id: number; title: string; hoursAgo: number; state: TicketState; requester: string; note: string; mine: boolean }

const FAKES: Fake[] = [
  { id: 2090, title: "Printer offline", hoursAgo: 3, state: "In Progress", requester: "Office Staff", note: "Still offline this morning, can you come by?", mine: true },
  { id: 2095, title: "Wifi in room 207", hoursAgo: 8, state: "In Progress", requester: "Sample Teacher", note: "The dongle helped but it drops every hour.", mine: true },
  { id: 2097, title: "Student account locked", hoursAgo: 9, state: "In Progress", requester: "Test Person", note: "New password: •••• (the Mac hides these).", mine: true },
  { id: 2088, title: "iPad app won't open", hoursAgo: 20, state: "Awaiting Reply", requester: "Speech Therapist", note: "Which iPad is it? The serial is on the back.", mine: true },
  { id: 2101, title: "Laptop won't power on", hoursAgo: 1, state: "Open", requester: "Sample Teacher", note: "It clicks when I press the power button. Water got on the keyboard yesterday.", mine: false },
  { id: 2102, title: "Room 12 projector", hoursAgo: 5, state: "Open", requester: "Test Person", note: "Projector says no signal from the laptop dock.", mine: false },
];

function ticket(f: Fake, now: Date): Ticket {
  const at = new Date(now.getTime() - f.hoursAgo * 3600000);
  const written = at.toUTCString().replace("GMT", "(UTC +00:00)");
  return { id: f.id, title: f.title, state: f.state, requester: f.requester, type: "IT Support", mine: f.mine,
    note: { author: f.requester, date: written, text: f.note }, opened: at.toISOString(), updated: at.toISOString(), done: false };
}

export function demoWork(now: Date): WorkList {
  const all = FAKES.map((f) => ticket(f, now));
  return { connected: true, at: now.toISOString(), mine: all.filter((t) => t.mine), queue: all.filter((t) => !t.mine) };
}
