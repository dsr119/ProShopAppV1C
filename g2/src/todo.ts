// Doug's to-dos (the same list as Punchlist and "Hey Even, what's on my
// to-do list"), shaped into the short lines the glasses show. Pure helpers:
// no SDK or network here, so the tests run them as-is.
import { addDays, clip, dayLabel, shortDay, type Row } from "./shop.ts";

export interface Todo {
  id: number;
  uid: string;
  title: string;
  notes: string;
  due: string | null;          // YYYY-MM-DD
  time: string | null;         // Punchlist's time of day
  important: boolean;          // Punchlist's star
  tags: string[];
  project: string | null;
  done: boolean;               // only today's finished ones come back
}

export interface TodoRow extends Row {
  todo?: Todo;
}

const LIST_MAX = 20;
const BOX = 27;

type Group = 0 | 1 | 2 | 3 | 4;   // overdue, today, coming up, no date, done today
function group(t: Todo, today: string): Group {
  if (t.done) return 4;
  if (!t.due) return 3;
  if (t.due < today) return 0;
  if (t.due === today) return 1;
  return 2;
}

/** Overdue first, then today, coming up, no date; starred first in each; done today last. */
export function sortTodos(todos: Todo[], today: string): Todo[] {
  return [...todos].sort((a, b) =>
    group(a, today) - group(b, today)
    || Number(b.important) - Number(a.important)
    || (a.due || "9999").localeCompare(b.due || "9999")
    || a.id - b.id);
}

function when(t: Todo, today: string): string {
  if (!t.due) return "";
  if (t.due < today) return t.due === addDays(today, -1) ? "Yesterday" : `Late ${Number(t.due.slice(5, 7))}/${Number(t.due.slice(8, 10))}`;
  return shortDay(t.due, today);
}

export function todoLabel(t: Todo, today: string, max = 64): string {
  // The glasses font has ★ but no ✓ (it shows as a blank).
  if (t.done) return clip(`Done · ${t.title}`, max);
  const mark = t.important ? "★ " : "";
  const w = when(t, today);
  return clip(`${mark}${w ? `${w} · ` : ""}${t.title}`, max);
}

export function todoDetail(t: Todo, today: string): string {
  return [
    `${t.important ? "★ " : ""}${t.title}`,
    t.due ? `${t.due < today && !t.done ? "Overdue: was due" : "Due"} ${dayLabel(t.due, today)}${t.time ? `, ${t.time}` : ""}` : "No due date",
    t.project ? `Project: ${t.project}` : "",
    t.tags.length ? t.tags.map((x) => `#${x}`).join(" ") : "",
    t.notes ? `Note: ${t.notes}` : "",
    "",
    t.done ? "Done today. Press: put it back on the list" : "Press: mark done",
  ].filter((line, i, all) => line || (i > 0 && all[i - 1])).join("\n").trim();
}

/** The "To-do" list page: a line each, pressed to open. */
export function todoRows(todos: Todo[], today: string): TodoRow[] {
  const sorted = sortTodos(todos, today);
  if (!sorted.length) return [{ label: "Nothing on the list" }];
  const rows: TodoRow[] = sorted.map((t) => ({ label: todoLabel(t, today), detail: todoDetail(t, today), todo: t }));
  return rows.length <= LIST_MAX ? rows : [...rows.slice(0, LIST_MAX - 1), { label: `…${rows.length - LIST_MAX + 1} more in Punchlist` }];
}

/** A summary line for the dashboard nav: "To-do · 6 open · 2 late". */
export function todoNav(todos: Todo[] | null, today: string): string {
  if (!todos) return "▶ To-do";
  const open = todos.filter((t) => !t.done);
  const late = open.filter((t) => t.due && t.due < today).length;
  const dueToday = open.filter((t) => t.due === today).length;
  const bits = [`${open.length} open`];
  if (late) bits.push(`${late} late`);
  if (dueToday) bits.push(`${dueToday} today`);
  return clip(`▶ To-do · ${bits.join(" · ")}`, BOX * 2);
}

/** Which screen EDITH asked for; ignored when it's old news or already handled. */
export interface ScreenWish { id?: string; screen: string | null; arg?: string | null; at?: string }
export function newWish(w: ScreenWish, lastId: string, now = Date.now()): ScreenWish | null {
  if (!w || !w.screen || !w.id || w.id === lastId) return null;
  if (w.at && now - Date.parse(w.at) > 60_000) return null;
  return ["todos", "dash", "appts", "tickets", "spec"].includes(w.screen) ? w : null;
}
