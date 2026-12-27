// Work Tickets inside the EDITH hub: your IU19 helpdesk tickets as a to-do
// list. The same screens as the separate Work Tickets app (g2-tickets):
//
//   List     your open tickets (newest activity first, waiting-on-them last),
//            then new unassigned ones from the last 3 days. Press one to open
//            it. Double press goes back to the hub.
//   Ticket   who, state and the newest note. Below: Check off, Reply.
//            Hold anywhere on it to reply by voice. Double press goes back.
//   Reply    talk, then press (or release, if holding). The words show:
//            press to send, hold to say it again, double press to drop it.
//            The reply goes to the helpdesk email, so it lands on the ticket.
//   Menu     (tap, then long press) Refresh, Undo check-off.
//
// The hub owns the bridge, the clock and the sleep timer; this module owns
// its own screens while it's open and hands every gesture back when it's done.
import { AudioInputSource, type EvenAppBridge } from "@evenrealities/even_hub_sdk";
import { checkOff, connectCheck, connectStart, loadMail, sendReply, transcribe } from "./api";
import { isDemo } from "./demo";
import { fitItem } from "../shop";
import { buildTodo, clip, detailText, fitPage, openTodo, parseTicketEmail, rowLabel, toBase64, type Ticket } from "./tickets";

const W = 576, H = 288;
const MAX_AUDIO_BYTES = 30 * 32000;
const MAX_ROWS = 20;               // the firmware's list limit
const ACTIONS = ["Check off", "Reply (or hold to talk)"];

export type WorkGesture = "press" | "double" | "hold" | "release" | "up" | "down";
type Page = "list" | "ticket" | "voice";
type VoiceStep = "listening" | "hearing" | "confirm" | "sending" | "sent" | "error";

export interface WorkHost {
  bridge: () => EvenAppBridge | null;
  /** Back to the hub. */
  exit: () => Promise<unknown>;
  /** The hub's hands-free mic is open: leave it open after a reply. */
  micShared: () => boolean;
  /** A line for the phone screen. */
  note: (msg: string) => void;
  /** The ticket counts changed (the hub's list shows them). */
  changed: () => void;
  /** Work Tickets is what's on the glasses (and they're awake): only then may it draw. */
  active?: () => boolean;
}

export function createWorkTickets(host: WorkHost) {
  const s = {
    page: "list" as Page,
    password: "",
    me: "",
    mine: [] as Ticket[],
    queue: [] as Ticket[],
    rows: [] as (Ticket | null)[],
    open: null as Ticket | null,
    lastChecked: null as Ticket | null,
    status: "",
    loaded: false,
    step: "listening" as VoiceStep,
    recording: false,
    holdToTalk: true,
    chunks: [] as Uint8Array[],
    bytes: 0,
    heard: "",
    message: "",
  };

  const ready = () => !!s.password || isDemo();
  const menu = () => ({ menuItems: [{ itemName: "Refresh", itemID: 1 }, { itemName: "Undo check-off", itemID: 2 }] });
  const text = (id: number, name: string, y: number, h: number, content: string, capture = 0, extra = {}) =>
    ({ xPosition: 0, yPosition: y, width: W, height: h, containerID: id, containerName: name, content, isEventCapture: capture, paddingLength: 4, ...extra });

  function listRows(): { labels: string[]; rows: (Ticket | null)[] } {
    const labels: string[] = [];
    const rows: (Ticket | null)[] = [];
    for (const t of s.mine) { labels.push(rowLabel(t)); rows.push(t); }
    if (s.queue.length) {
      labels.push(clip(`— New, unassigned (${s.queue.length}) —`));
      rows.push(null);
      for (const t of s.queue) { labels.push(rowLabel(t)); rows.push(t); }
    }
    if (!labels.length) {
      labels.push(!ready() ? "Set the tickets password on your phone" : s.loaded ? "Nothing open. Nice." : "Loading…");
      rows.push(null);
    }
    return { labels: labels.slice(0, MAX_ROWS), rows: rows.slice(0, MAX_ROWS) };
  }

  function listPage() {
    const { labels, rows } = listRows();
    s.rows = rows;
    return {
      containerTotalNum: 2,
      textObject: [text(1, "title", 0, 32, `WORK TICKETS · ${s.mine.length} mine   ${s.status}`, 0, { textColor: 3 })],
      listObject: [{
        xPosition: 0, yPosition: 32, width: W, height: H - 32,
        containerID: 2, containerName: "list", isEventCapture: 1,
        itemContainer: { itemCount: labels.length, itemName: labels.map(fitItem), isItemSelectBorderEn: 1 },
      }],
      menuObject: menu(),
    };
  }

  function ticketPage() {
    return {
      containerTotalNum: 2,
      textObject: [text(3, "detail", 0, 200, detailText(s.open!))],
      listObject: [{
        xPosition: 0, yPosition: 202, width: W, height: H - 202,
        containerID: 4, containerName: "actions", isEventCapture: 1,
        itemContainer: { itemCount: ACTIONS.length, itemName: ACTIONS, isItemSelectBorderEn: 1 },
      }],
      menuObject: menu(),
    };
  }

  function voiceText(): string {
    const t = s.open!;
    const body = {
      listening: s.holdToTalk ? "● Listening… release when done" : "● Listening… press when done",
      hearing: "Hearing that…",
      confirm: `"${s.heard}"\n\nPress: send · Hold: say again · Double: drop it`,
      sending: `"${s.heard}"\n\nSending…`,
      sent: `"${s.heard}"\n\nSent. Press to go back.`,
      error: `${s.message}\n\nPress: back · Hold: try again`,
    }[s.step];
    return fitPage(`Reply to #${t.id} ${t.title}\n\n${body}`);
  }

  async function show(page: Page) {
    const bridge = host.bridge();
    if (!bridge) return;
    s.page = page;
    if (host.active && !host.active()) return;   // a load that ended late doesn't draw over another page
    const layout = page === "list" ? listPage() : page === "ticket" ? ticketPage()
      : { containerTotalNum: 1, textObject: [text(5, "wvoice", 0, H, voiceText(), 1)], menuObject: menu() };
    await bridge.rebuildPageContainer(layout as never);
  }

  async function refreshVoice() {
    const bridge = host.bridge();
    if (!bridge) return;
    if (s.page !== "voice") return show("voice");
    if (host.active && !host.active()) return;
    await bridge.textContainerUpgrade({ containerID: 5, containerName: "wvoice", content: voiceText() } as never);
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  /** Loads the mailbox; redraws the list if it's on screen and `active`. */
  async function load(active: boolean) {
    if (!ready()) { s.status = ""; s.mine = []; s.queue = []; host.changed(); if (active && s.page === "list") await show("list"); return; }
    try {
      const box = await loadMail(s.password);
      s.me = box.me;
      const events = box.mails.map((m) => parseTicketEmail(m, s.me)).filter((e) => e !== null);
      ({ mine: s.mine, queue: s.queue } = openTodo(buildTodo(events, box.checked), new Date()));
      s.status = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
      s.loaded = true;
    } catch (err) {
      s.status = "Offline";
      host.note(`Work tickets: ${(err as Error).message}`);
    }
    host.changed();
    if (active && s.page === "list") await show("list");
  }

  async function checkOffOpen() {
    const t = s.open;
    if (!t) return;
    t.done = true;
    s.mine = s.mine.filter((x) => x !== t);
    s.queue = s.queue.filter((x) => x !== t);
    s.lastChecked = t;
    host.changed();
    await show("list");
    try { await checkOff(s.password, t.id); } catch (err) { host.note(`Couldn't save the check-off: ${(err as Error).message}`); }
  }

  async function undoCheck() {
    const t = s.lastChecked;
    if (!t) return;
    s.lastChecked = null;
    try { await checkOff(s.password, t.id, true); } catch { /* the refresh shows the truth */ }
    await load(true);
  }

  // -------------------------------------------------------------------------
  // Voice reply
  // -------------------------------------------------------------------------

  async function startRecording(holdToTalk: boolean) {
    const bridge = host.bridge();
    if (!bridge || s.recording || !s.open) return;
    s.recording = true;
    s.holdToTalk = holdToTalk;
    s.chunks = [];
    s.bytes = 0;
    s.step = "listening";
    await refreshVoice();
    if (!host.micShared()) await bridge.audioControl(true, AudioInputSource.Glasses);
  }

  async function stopRecording() {
    const bridge = host.bridge();
    if (!bridge || !s.recording) return;
    s.recording = false;
    if (!host.micShared()) await bridge.audioControl(false);
    if (s.bytes < 8000 && !isDemo()) return show("ticket");   // a slip, not speech
    s.step = "hearing";
    await refreshVoice();
    try {
      s.heard = await transcribe(s.password, toBase64(s.chunks));
      if (s.heard) s.step = "confirm";
      else { s.step = "error"; s.message = "I didn't catch that."; }
    } catch (err) {
      s.step = "error";
      s.message = `Couldn't hear that: ${(err as Error).message}`;
    }
    s.chunks = [];
    await refreshVoice();
  }

  async function send() {
    const t = s.open;
    if (!t?.replyTo) { s.step = "error"; s.message = "No email to reply to."; return refreshVoice(); }
    s.step = "sending";
    await refreshVoice();
    try {
      await sendReply(s.password, t.replyTo, s.heard);
      s.step = "sent";
    } catch (err) {
      s.step = "error";
      s.message = `Not sent: ${(err as Error).message}`;
    }
    await refreshVoice();
  }

  return {
    /** Opens the ticket list (fresh data loads behind it). */
    async enter() {
      s.open = null;
      await show("list");
      await load(true);
    },
    /** The list or ticket screen as it stands, to draw under EDITH's pop-up. */
    layout: () => (s.page === "ticket" && s.open ? ticketPage() : listPage()),
    /** Redraws whatever was on screen (after the lenses wake). */
    redraw: () => show(s.page === "voice" && !s.open ? "list" : s.page),
    /** Going to sleep: a reply in progress isn't worth coming back to. */
    settle() { if (s.page === "voice" && !s.recording) s.page = s.open ? "ticket" : "list"; },
    busy: () => s.recording || (s.page === "voice" && (s.step === "hearing" || s.step === "sending")),
    atList: () => s.page === "list",
    onAudio(pcm: Uint8Array): boolean {
      if (!s.recording) return false;
      s.chunks.push(pcm);
      s.bytes += pcm.length;
      if (s.bytes >= MAX_AUDIO_BYTES) stopRecording();
      return true;
    },
    async onMenu(id: number) {
      if (id === 1) return load(true);
      if (id === 2) return undoCheck();
    },
    async onGesture(g: WorkGesture, index: number) {
      if (s.page === "list") {
        if (g === "double") return host.exit();
        if (g !== "press") return;
        const t = s.rows[index];
        if (t) { s.open = t; return show("ticket"); }
        if (!s.loaded && ready()) return load(true);   // "Loading…"/"Offline": press to retry
        return;
      }
      if (s.page === "ticket") {
        if (g === "hold") { await show("voice"); return startRecording(true); }
        if (g === "double") return show("list");
        if (g !== "press") return;
        if (index === 0) return checkOffOpen();
        await show("voice");
        return startRecording(false);
      }
      // Reply page.
      if (g === "release") return s.holdToTalk ? stopRecording() : undefined;
      if (s.recording && g === "double") {   // changed his mind: nothing is sent
        s.recording = false;
        s.chunks = [];
        if (!host.micShared()) await host.bridge()?.audioControl(false);
        return show("ticket");
      }
      if (s.recording) return g === "press" ? stopRecording() : undefined;
      if (s.step === "hearing" || s.step === "sending") return;
      if (g === "hold") return startRecording(true);
      if (s.step === "confirm") {
        if (g === "press") return send();
        if (g === "double") return show("ticket");
        return;
      }
      if (g === "press" || g === "double") return show("ticket");
    },
    /** For the hub's list: "3 mine · 2 new", or why there's nothing. */
    summary(): string {
      if (!ready()) return "set up on phone";
      if (!s.loaded) return s.status === "Offline" ? "offline" : "";
      return `${s.mine.length} mine${s.queue.length ? ` · ${s.queue.length} new` : ""}`;
    },
    load,
    get password() { return s.password; },
    setPassword(pw: string) { s.password = pw.trim(); s.loaded = false; },
    connectStart: () => connectStart(s.password),
    connectCheck: () => connectCheck(s.password),
  };
}

export type WorkTickets = ReturnType<typeof createWorkTickets>;
