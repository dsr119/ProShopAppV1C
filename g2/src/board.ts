// The to-do board: Punchlist's four columns (Backlog, To Do, Doing, Done) of
// projects on the glasses, with the to-do list above them. Pure helpers: no
// SDK or network here, so the tests run them as-is.
//
//   Board   a strip for the to-do list, then the four columns side by side.
//           Swipe moves the bright box; press opens it; double press: back.
//   Column  the column's cards, a line each. Press one to open it.
//   Card    what's on it (due, notes, tasks), then what you can do: move it
//           to another column, or tick one of its tasks off.
import { clip, dayLabel } from "./shop.ts";
import type { Todo } from "./todo.ts";

export type Status = "backlog" | "todo" | "doing" | "done";

export interface Card {
  id: number;
  uid: string;
  title: string;
  notes: string;
  due: string | null;
  status: Status;
  tags: string[];
  tasks: Todo[];
}

export interface Board {
  projects: Card[];
  tasks: Todo[];       // to-dos not in any project
}

export const COLUMNS: { status: Status; name: string }[] = [
  { status: "backlog", name: "Backlog" },
  { status: "todo", name: "To Do" },
  { status: "doing", name: "Doing" },
  { status: "done", name: "Done" },
];

/** What the bright box is on: 0 = the to-do strip, 1-4 = the columns. */
export type Focus = 0 | 1 | 2 | 3 | 4;

export const columnOf = (f: Focus) => COLUMNS[f - 1];
export const cardsIn = (b: Board, s: Status) => b.projects.filter((p) => p.status === s);

/** Open on Doing when something's in it, otherwise To Do. */
export function firstFocus(b: Board | null): Focus {
  return b && cardsIn(b, "doing").length ? 3 : 2;
}

/** Swipe forward goes right (strip, Backlog, To Do, Doing, Done); it stops at the ends. */
export function moveFocus(f: Focus, dir: "up" | "down"): Focus {
  return Math.min(4, Math.max(0, f + (dir === "down" ? 1 : -1))) as Focus;
}

// A column is about 13 characters wide and 7 lines tall on the glasses.
export const COL_CHARS = 13;
const COL_LINES = 6;

function short(s: string, n: number): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length <= n ? one : `${one.slice(0, n - 1).trimEnd()}…`;
}

/** One column box: its name and count, then as many card titles as fit. */
export function columnBox(b: Board | null, f: Focus, note = ""): string {
  const col = columnOf(f);
  if (!b) return `${col.name.toUpperCase()}\n${note || "Loading…"}`;
  const cards = cardsIn(b, col.status);
  const head = `${col.name.toUpperCase()} ${cards.length}`;
  if (!cards.length) return `${head}\n·`;
  const shown = cards.length <= COL_LINES ? cards : cards.slice(0, COL_LINES - 1);
  const lines = shown.map((c) => short(c.title, COL_CHARS));
  if (shown.length < cards.length) lines.push(`+${cards.length - shown.length} more`);
  return [head, ...lines].join("\n");
}

/** The strip over the columns: "TO-DO LIST · 4 open · Clean Car · Shoes and…". */
export function stripBox(todos: Todo[] | null, note = ""): string {
  if (!todos) return clip(`TO-DO LIST · ${note || "Loading…"}`, 58);
  const open = todos.filter((t) => !t.done);
  if (!open.length) return "TO-DO LIST · nothing open";
  return clip(`TO-DO LIST · ${open.length} open · ${open.map((t) => t.title).join(" · ")}`, 56);
}

export function boardHead(f: Focus, said = ""): string {
  if (said) return clip(said, 58);
  const where = f === 0 ? "the to-do list" : columnOf(f).name;
  return `TO-DO BOARD · ${where} · swipe · press: open`;
}

function progress(c: Card): string {
  if (!c.tasks.length) return "";
  return `${c.tasks.filter((t) => t.done).length}/${c.tasks.length}`;
}

/** A card's line in its column's list: "Proshop Website · 0/2 · due Fri". */
export function cardLabel(c: Card, today: string): string {
  const bits = [c.title];
  const p = progress(c);
  if (p) bits.push(p);
  if (c.due) bits.push(`${c.due < today && c.status !== "done" ? "late" : "due"} ${dayLabel(c.due, today)}`);
  return clip(bits.join(" · "), 64);
}

export function columnTitle(f: Focus, b: Board): string {
  const col = columnOf(f);
  const n = cardsIn(b, col.status).length;
  return `${col.name.toUpperCase()} · ${n} card${n === 1 ? "" : "s"} · press: open · double: board`;
}

/** The top of a card: title, where it is, due, tags, the start of its notes. */
export function cardText(c: Card, today: string): string {
  const col = COLUMNS.find((x) => x.status === c.status)!;
  const p = progress(c);
  const lines = [
    clip(c.title, 60),
    [`In ${col.name}`, c.due ? `due ${dayLabel(c.due, today)}` : "", p ? `${p} tasks done` : "",
      c.tags.length ? c.tags.map((t) => `#${t}`).join(" ") : ""].filter(Boolean).join(" · "),
  ];
  if (c.notes.trim()) lines.push(clip(c.notes, 60));
  return lines.join("\n");
}

export type CardAction = { label: string; move?: Status; task?: Todo };

/**
 * What can be done with a card, in the order you'd want it: on to the next
 * column first, then the others, then its tasks (press one to tick it off).
 */
export function cardActions(c: Card): CardAction[] {
  const at = COLUMNS.findIndex((x) => x.status === c.status);
  const order = [at + 1, at + 2, at + 3, at - 1, at - 2, at - 3].filter((i) => i >= 0 && i < COLUMNS.length && i !== at);
  const seen = new Set<number>();
  const moves: CardAction[] = [];
  for (const i of order) {
    if (seen.has(i)) continue;
    seen.add(i);
    moves.push({ label: `${i > at ? "▶ Move to" : "◀ Back to"} ${COLUMNS[i].name}`, move: COLUMNS[i].status });
  }
  const tasks = [...c.tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.id - b.id)
    .map((t): CardAction => ({ label: clip(`${t.done ? "Done · " : "Task · "}${t.title}`, 64), task: t }));
  return [...moves, ...tasks];
}

/** After a move: the board says so, with the box on the card's new column. */
export function movedLine(c: Card, to: Status): string {
  const col = COLUMNS.find((x) => x.status === to)!;
  return `Moved "${short(c.title, 28)}" to ${col.name}`;
}

export const focusOfStatus = (s: Status): Focus => (COLUMNS.findIndex((x) => x.status === s) + 1) as Focus;

/** The board after moving a card, before the Mac answers (so it feels instant). */
export function withMove(b: Board, id: number, to: Status): Board {
  const card = b.projects.find((p) => p.id === id);
  if (!card) return b;
  const rest = b.projects.filter((p) => p.id !== id);
  const at = rest.findIndex((p) => p.status === to);
  const moved = { ...card, status: to };
  // On top of its new column, the way the Mac files it.
  if (at < 0) {
    const after = rest.findIndex((p) => COLUMNS.findIndex((x) => x.status === p.status) > COLUMNS.findIndex((x) => x.status === to));
    return { ...b, projects: after < 0 ? [...rest, moved] : [...rest.slice(0, after), moved, ...rest.slice(after)] };
  }
  return { ...b, projects: [...rest.slice(0, at), moved, ...rest.slice(at)] };
}
