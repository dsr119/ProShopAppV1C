// Work Tickets inside the EDITH hub: your IU19 helpdesk tickets as a to-do
// list, built on the Mac (edith-agent src/work.mjs) from the helpdesk email.
//
//   List     your open tickets (newest activity first, waiting-on-them last),
//            then new unassigned ones from the last 3 days. Press one to open
//            it. Double press goes back to the hub. The last list shows at
//            once; a fresh one loads behind it.
//   Ticket   who, state and the newest note. Below: Check off. Double press
//            goes back. (Replies are off for now: the forwarding mailbox isn't
//            Doug's IU19 address. ACTIONS is where Reply would come back.)
//   Menu     (tap, then long press) Refresh, Undo check-off.
//   Hold     anywhere in Work Tickets talks to EDITH, as everywhere else.
//
// IU19 was promised that ticket text never reaches EDITH's agent or voice:
// nothing here calls talk, /app/ask or /app/speak, and host.note only gets counts.
//
// The hub owns the bridge, the clock and the sleep timer; this module owns
// its own screens while it's open and hands every gesture back when it's done.
import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import type { Edith } from "../api";
import { checkOff, loadWork } from "./api";
import { fitItem } from "../shop";
import { detailText, rowLabel, type Ticket } from "./tickets";
import { emptyRows, phoneLine, problemRows, putBack, summaryText, takeOff, titleText, type Taken, type WorkView } from "./list";

const W = 576, H = 288;
const MAX_ROWS = 20;               // the firmware's list limit
const ACTIONS = ["Check off"];
const MESSAGE_MS = 6000;           // "#2090 checked off" stays this long

export type WorkGesture = "press" | "double" | "hold" | "release" | "up" | "down";
type Page = "list" | "ticket";

export interface WorkHost {
  bridge: () => EvenAppBridge | null;
  /** The Mac, with the glasses code. */
  edith: () => Edith;
  /** The glasses code is set on the phone (or it's the demo). */
  hasEdith: () => boolean;
  /** Back to the hub. */
  exit: () => Promise<unknown>;
  /** Work Tickets is on the glasses now (not left, not asleep): late answers draw only then. */
  active: () => boolean;
  /** The status line on the phone screen (counts only, never ticket text). */
  note: (msg: string) => void;
  /** The ticket counts changed (the hub's list shows them). */
  changed: () => void;
  /** A screen where a press checks something off is up: a press meant for the list doesn't count. */
  holdPresses: () => void;
}

export function createWorkTickets(host: WorkHost) {
  const s = {
    page: "list" as Page,
    view: { hasCode: false, list: null, loading: false, offline: false, message: "" } as WorkView,
    rows: [] as (Ticket | null)[],
    shown: "",                     // the list rows last drawn, to redraw only the title when they're the same
    open: null as Ticket | null,
    lastChecked: null as Ticket | null,
    checking: 0,
    messageTimer: 0 as ReturnType<typeof setTimeout> | 0,
  };

  const view = (): WorkView => ({ ...s.view, hasCode: host.hasEdith() });
  const menu = () => ({ menuItems: [{ itemName: "Refresh", itemID: 1 }, { itemName: "Undo check-off", itemID: 2 }] });
  const text = (id: number, name: string, y: number, h: number, content: string, capture = 0, extra = {}) =>
    ({ xPosition: 0, yPosition: y, width: W, height: h, containerID: id, containerName: name, content, isEventCapture: capture, paddingLength: 4, ...extra });

  function listRows(): { labels: string[]; rows: (Ticket | null)[] } {
    const v = view();
    const labels: string[] = [];
    const rows: (Ticket | null)[] = [];
    const list = v.list?.connected ? v.list : null;
    for (const l of problemRows(v)) { labels.push(l); rows.push(null); }
    for (const t of list?.mine ?? []) { labels.push(rowLabel(t)); rows.push(t); }
    if (list?.queue.length) {
      labels.push(`— New, unassigned (${list.queue.length}) —`);
      rows.push(null);
      for (const t of list.queue) { labels.push(rowLabel(t)); rows.push(t); }
    }
    if (!rows.some((r) => r)) {
      labels.length = 0; rows.length = 0;
      for (const l of [...problemRows(v), ...emptyRows(v)]) { labels.push(l); rows.push(null); }
    }
    // Every item fits the glasses' 63 bytes, or the whole page is refused.
    return { labels: labels.slice(0, MAX_ROWS).map(fitItem), rows: rows.slice(0, MAX_ROWS) };
  }

  function listPage() {
    const { labels, rows } = listRows();
    s.rows = rows;
    s.shown = labels.join("\n");
    return {
      containerTotalNum: 2,
      textObject: [text(1, "title", 0, 32, titleText(view()), 0, { textColor: 3 })],
      listObject: [{
        xPosition: 0, yPosition: 32, width: W, height: H - 32,
        containerID: 2, containerName: "list", isEventCapture: 1,
        itemContainer: { itemCount: labels.length, itemName: labels, isItemSelectBorderEn: 1 },
      }],
      menuObject: menu(),
    };
  }

  function ticketPage() {
    return {
      containerTotalNum: 2,
      // Not capturing: an overflowing capturing box would eat a swipe.
      textObject: [text(3, "detail", 0, 230, detailText(s.open!))],
      listObject: [{
        xPosition: 0, yPosition: 232, width: W, height: H - 232,
        containerID: 4, containerName: "actions", isEventCapture: 1,
        itemContainer: { itemCount: ACTIONS.length, itemName: ACTIONS.map(fitItem), isItemSelectBorderEn: 1 },
      }],
      menuObject: menu(),
    };
  }

  async function show(page: Page) {
    const bridge = host.bridge();
    if (!bridge) return;
    s.page = page;
    const layout = page === "list" ? listPage() : ticketPage();
    await bridge.rebuildPageContainer(layout as never);
  }

  /** The list again: only the title when the rows are the same (keeps the highlight), else a rebuild. */
  async function redrawList() {
    const bridge = host.bridge();
    if (!bridge || s.page !== "list" || !host.active()) return;
    if (listRows().labels.join("\n") !== s.shown) return show("list");
    await bridge.textContainerUpgrade({ containerID: 1, containerName: "title", content: titleText(view()) } as never);
  }

  function say(message: string, active: boolean) {
    s.view.message = message;
    if (s.messageTimer) clearTimeout(s.messageTimer);
    s.messageTimer = setTimeout(() => { s.view.message = ""; s.messageTimer = 0; if (active) redrawList().catch(() => {}); }, MESSAGE_MS);
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  /** Loads the list from the Mac; redraws it if it's on screen and `active`. */
  async function load(active: boolean, fresh = false) {
    if (!host.hasEdith()) { s.view.list = null; host.note(phoneLine(view())); host.changed(); if (active) await redrawList(); return; }
    s.view.loading = true;
    try {
      const list = await loadWork(host.edith(), fresh);
      // A check-off still on its way to the Mac stays off the new list.
      s.view.list = s.lastChecked && s.checking ? takeOff(list, s.lastChecked.id)?.list ?? list : list;
      s.view.offline = false;
    } catch {
      s.view.offline = true;
    }
    s.view.loading = false;
    host.note(phoneLine(view()));
    host.changed();
    if (active) await redrawList();
  }

  async function checkOffOpen() {
    const t = s.open;
    const list = s.view.list;
    if (!t || !list) return;
    const taken = takeOff(list, t.id);
    if (!taken) return show("list");
    s.view.list = taken.list;
    s.lastChecked = t;
    s.checking++;
    s.view.message = `Checking off #${t.id}…`;
    host.changed();
    await show("list");
    try {
      await checkOff(host.edith(), t.id);
      s.checking--;
      say(`#${t.id} checked off`, true);
    } catch (err) {
      s.checking--;
      rollBack(taken);
      say(`Not checked off: #${t.id} is back`, true);
      host.note(`Couldn't check off #${t.id}: ${(err as Error).message}`);
    }
    host.changed();
    await redrawList();
  }

  function rollBack(taken: Taken) {
    if (s.view.list) s.view.list = putBack(s.view.list, taken);
    if (s.lastChecked?.id === taken.ticket.id) s.lastChecked = null;
  }

  async function undoCheck() {
    const t = s.lastChecked;
    if (!t) { say("Nothing to undo", true); return redrawList(); }
    s.lastChecked = null;
    try {
      await checkOff(host.edith(), t.id, true);
      say(`#${t.id} is back on the list`, true);
    } catch (err) {
      s.lastChecked = t;
      say(`Couldn't undo #${t.id}`, true);
      host.note(`Couldn't undo #${t.id}: ${(err as Error).message}`);
    }
    await load(true, true);
  }

  return {
    /** Opens the ticket list: the last one at once, a new one behind it. */
    async enter() {
      s.open = null;
      await show("list");
      await load(true);
    },
    /** Straight to one ticket (its pop-up was pressed); the list if it's gone. */
    async openTicket(id: number) {
      s.open = s.view.list?.mine.find((t) => t.id === id) ?? null;
      await show(s.open ? "ticket" : "list");
      host.holdPresses();
    },
    /** Doug's open tickets as last loaded, for the pop-up on the glasses (never sent anywhere). null before the first load. */
    mine: (): Ticket[] | null => (s.view.list?.connected ? s.view.list.mine : null),
    /** The list or ticket screen as it stands, to draw under EDITH's pop-up. */
    layout: () => (s.page === "ticket" && s.open ? ticketPage() : listPage()),
    /** Redraws whatever was on screen (after the lenses wake). */
    redraw: () => show(s.page === "ticket" && s.open ? "ticket" : "list"),
    settle() { /* nothing in progress is worth coming back to */ },
    busy: () => false,
    /** Hold talks to EDITH everywhere in Work Tickets (there's no voice reply for now). */
    atList: () => true,
    onAudio(_pcm: Uint8Array): boolean { return false; },
    async onMenu(id: number) {
      if (id === 1) { say("Refreshing…", true); await redrawList(); return load(true, true); }
      if (id === 2) return undoCheck();
    },
    async onGesture(g: WorkGesture, index: number) {
      if (s.page === "list") {
        if (g === "double") return host.exit();
        if (g !== "press") return;
        const t = s.rows[index];
        if (t) { s.open = t; await show("ticket"); return host.holdPresses(); }
        if (host.hasEdith() && (!s.view.list || s.view.offline)) return load(true, true);   // "Loading…"/"offline": press to retry
        return;
      }
      if (g === "double") { s.open = null; return show("list"); }
      if (g === "press" && ACTIONS[index] === "Check off") return checkOffOpen();
    },
    summary: () => summaryText(view()),
    load: (active: boolean) => load(active),
  };
}

export type WorkTickets = ReturnType<typeof createWorkTickets>;
