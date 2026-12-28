// EDITH on the Even G2: a home screen (the hub) with the apps we've made in it.
//
//   Hub       the time, date and glasses battery; the weather; roughly how
//             much Anthropic API money is left (worked out on the Mac). Below:
//             Pro Shop, Work Tickets, To-do, Spec sheets, Talk to EDITH.
//             The NOW line under them: the one thing that needs Doug, or
//             "All clear" (only when every feed answered lately).
//             Swipe moves the ▶ ◀ marker (one text call), press goes in;
//             double press inside an app comes back here. Double press on
//             the hub opens the quick panel (alerts, quiet hour, head
//             controls, hands-free, refresh, blank, exit). Hold anywhere:
//             talk to EDITH.
//   Grammar   the same everywhere: swipe = move, press = open/do, double =
//             back, hold = talk to EDITH, tap-then-hold = menu. Double while
//             recording cancels; double while EDITH thinks goes back and her
//             answer pops up when ready.
//   Painting  every glasses call goes through paint.ts (one at a time,
//             newest wins, presses wait for the page they act on).
//   Notices   postNotice() (notify.ts) is the one way anything pops up.
//   Head      head.ts: look up while blank = the glance page; nod twice =
//             open; tilt = back. Never sends, saves or ticks anything off.
//   Work Tickets  the IU19 helpdesk tickets (see work/app.ts).
//   Texts     Doug's latest iMessage conversations, from the Mac mini (see
//             texts.ts). Press one to read it; below it, three replies EDITH
//             thought of, "Say my own reply", fresh ideas, the whole
//             conversation. Pick a reply (or hold and say one) and the exact
//             words show with who they go to: press to send, double to drop.
//             Nothing goes out without that press.
//   Alerts    one list of what needs Doug (alerts.ts): new texts, texts he
//             hasn't answered (shop customers after an hour, others after
//             four), urgent email, the next appointment, to-dos due today or
//             late. Press one to go to it; a text opens ready to reply.
//   Email     the last two days of email the Mac sorted, urgent first; press
//             for the summary. Read-only.
//   Pop-up    a text from a person that comes in while EDITH is open pops
//             up over the bottom of the screen for 12 seconds (held while
//             recording, sending, changing a number or asking EDITH): press
//             to read and reply, hold to say a reply, double press for
//             later. Several: "1 of 3", swipe for the next. Phone setting,
//             on by default. Urgent email and appointments pop up too.
//
// Pro Shop:
//   Dashboard the time, today's appointments, open tickets. Below them:
//             All appointments, All tickets. Double press goes back to the
//             hub. (To-do has its own icon on the hub, not in here.)
//   Lists     every booking from today on / every open ticket. Press one
//             for its details; double press goes back.
//   Hold      talk to EDITH (OpenClaw on the Mac mini, the same agent as
//             "Hey Even"). Release, and the glasses show what was heard: press
//             to send it, hold to say it again, double press to drop it.
//   Hands-free  (menu) the mic stays open while the app is; "Hey EDITH,
//             make a work order" shows the words and sends them after a
//             3 second countdown unless you double press. When EDITH asks
//             something back, just answer: no wake word needed for 30 seconds.
//   Spec sheet  "Pull up the spec sheet for Joe Sutton" (held or hands-free)
//             finds the bowler in ProshopSpeccy and shows the sheet in three
//             parts: fingers, span, thumb. Press for the next part. On the
//             span, swipe between Full, Cut to Cut and Cut to Outer (only the
//             ones measured). Double press goes back. After the thumb, a
//             press opens "change a number": pick one, swipe its wheel (the
//             same values as ProshopSpeccy), press to see old → new, press
//             again to save. Saving adds a revision in ProshopSpeccy and
//             keeps the old one; nothing is saved without that last press.
//   To-do     Doug's board, the same one as Punchlist (see board.ts): the
//             to-do list strip on top, then Backlog, To Do, Doing and Done
//             side by side. Swipe to move the bright box, press to open it.
//             In a column, press a card for its details, then move it to
//             another column or tick off one of its tasks. The strip opens
//             the plain to-do list (press one, press again to tick it off).
//             From the EDITH Mac mini over Tailscale.
//   Show me   Ask "Hey Even, show my to-dos" (or the appointments, tickets,
//             the dashboard, or someone's spec sheet) while this app is open,
//             and it switches there within a few seconds.
//   Sleep     after the minutes set on the phone (default 2) with no touch,
//             the lenses go blank (black pixels are off on the G2; apps can't
//             turn the display off). Any touch wakes it to where you were;
//             that first touch does nothing else. "Show me…" and "Hey EDITH"
//             wake it too.
//   Menu      (tap, then long press) Talk to EDITH, Spec sheet,
//             Refresh, Switch house, Start / Stop hands-free.
//
// The phone screen holds the settings: the Mac mini's address and
// glasses code, and the house.
import {
  AppLocationAccuracy,
  AudioInputSource,
  OsEventTypeList,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from "@evenrealities/even_hub_sdk";
import { sendMirror, speakOnMac, ask, sendTiming, EDITH_DEFAULT_URL, loadMail, findBowlers, loadAppointments, loadBoard, loadHub, loadSpecSheet, loadTickets, saveSpecSheet, loadTodos,
  moveCard, screenWish, setTodoDone, draftReply, loadChat, loadChats, sendReply, suggestReplies,
  transcribe, type Edith, type SpecBowler , loadPlaces, loadReminders, reminderSeen, savePlace, sendWhere } from "./api";
import { isDemo } from "./demo";
import { createPlaces, isLong, reminderDetail, reminderWords, type ReminderItem } from "./places";
import { alertsTitle, applySeen, buildAlerts, mailDetail, mailLabel, newArrivals, newestAt, noSeen, readSeen, shopNowTime,
  trimSeen, type Alert, type MailInfo } from "./alerts";
import { EarlyHearing, wakeSplit } from "./listen";
import { sendPlan, type Plan } from "./confirm";
import { newTurnId, TurnClock } from "./turns";
import { hubGrid, hubMarker, imageApps, moveSel, selInImage, statusBox, timeBox, type HubApp, type HubInfo } from "./hub";
import { GATE_DEFAULT, GATE_WHEEL, SwipeGate } from "./gate";
import { nowLine, type Feed } from "./now";
import { CLOCK_H, CLOCK_W, NOTICE_ICON, TILE_H, TILE_W, clockBytes, noticeIconBytes, tileBytes } from "./icons";
import { HeadDetector, type HeadEvent, type HeadSense } from "./head";
import { Ticker, countdownBar, levelBar, pcmLevel, thinkingDots } from "./motion";
import { chatLabel, chatsTitle, convoAll, convoText, replyActions, sendText, unreadChats,
  type Chat, type Conversation, type ReplyAction, type SendStep } from "./texts";
import { createWorkTickets, type WorkGesture } from "./work/app";
import { rowLabel } from "./work/tickets";
import { Mirror, mirrored } from "./mirror";
import { painted, type Painter } from "./paint";
import { diffLayout, staleTitle } from "./layout-diff";
import { Notices, NOTICE_SHOW_MS, fromPerson, noticeWords, type Notice } from "./notify";
import { appointmentRows, capRows, dashAppointments, dashTickets, fitItem, fitPage, longDate, shopSummary, shopToday, ticketRows, toBase64,
  type Appointment, type Place, type Row, type Ticket } from "./shop";
import { fingerHole, fingerMiddle, fingerPitch, firstSpanMode, nameQueries, nextSpanMode, pickLabel, spanBox, spanSelector,
  specParts, specRequest, specTitle, thumbHole, thumbInsert, thumbPitch, titleCase,
  type SpanMode, type SpecPart, type SpecSheet } from "./spec";
import { applyChange, changeNote, currentLabel, editFields, fieldRow, reviewText, turn, unchanged, wheelFor, wheelStart,
  wheelText, type EditField, type WheelValue } from "./spec-edit";
import { spokenChange } from "./spec-voice";
import { Voice, VOICE_MODES, pickVoice, type VoiceMode } from "./speak";
import { newWish, todoRows, type Todo, type TodoRow } from "./todo";
import { boardHead, cardActions, cardLabel, cardsIn, cardText, columnBox, columnOf, columnTitle, firstFocus, focusOfStatus,
  movedLine, moveFocus, stripBox, withMove, type Board, type Card, type CardAction, type Focus, type Status } from "./board";

const W = 576, H = 288;
const MAX_AUDIO_BYTES = 30 * 32000;   // 30 seconds of 16 kHz 16-bit mono
const COUNTDOWN = 3;                  // seconds before a hands-free command is sent
const WAKE_WAIT_MS = 8000;            // after a bare "Hey EDITH", how long to wait for the rest
const ANSWER_WAIT_MS = 30000;         // after EDITH asks something, how long an answer needs no wake word
const BACK_HOME_MS = 20000;           // hands-free: an answer stays up this long, then back
const WISH_EVERY_MS = 4000;           // how often to ask the Mac which screen EDITH wants
const SLEEP_CHOICES = [0, 30, 60, 120, 300, 600];   // seconds; 0 = never (phone setting)
const SLEEP_DEFAULT = 120;
const HUB_EVERY_MS = 5 * 60000;       // credits and weather (the Mac caches them for 15 minutes)
const WORK_EVERY_MS = 5 * 60000;      // the work mailbox, for the count on the hub
const WHERE_EVERY_MS = 30 * 60000;    // the phone's location, for the weather
const TEXTS_EVERY_MS = 30000;         // new texts, for the pop-up and Alerts (while the lenses are blank)
const TEXTS_AWAKE_MS = 15000;         // … and while they're on
const MAIL_EVERY_MS = 5 * 60000;      // the Mac checks email every 5 minutes too

const PLACES: Place[] = ["Valley", "South Side", "Both"];

type Page = "hub" | "work" | "dash" | "appts" | "tickets" | "detail" | "voice" | "spec" | "pick" | "todos" | "todo"
  | "specedit" | "specwheel" | "specreview"
  | "board" | "column" | "card" | "texts" | "chat" | "textsend" | "alerts" | "mail" | "notice" | "panel" | "glance";
type ListPage = "appts" | "tickets";
type HeadMode = "off" | "lookup" | "all";
type PanelAct = "alerts" | "quiet" | "head" | "handsfree" | "refresh" | "blank" | "exit";
type VoiceStep = "listening" | "hearing" | "waiting" | "confirm" | "thinking" | "answer" | "error";

const app = {
  bridge: null as EvenAppBridge | null,
  painter: null as Painter | null,   // every drawing call goes through it, one at a time
  pressAfter: 0,            // presses before this (ms, performance.now) are ignored: the screen just changed
  doubleAfter: 0,           // the same for double presses (only a new pop-up holds those)
  page: "hub" as Page,
  back: "hub" as Page,      // where press / double press returns from details or EDITH
  root: "hub" as "hub" | "dash",   // where To-do and spec sheets go back to: the hub, or Pro Shop's dashboard
  // hub
  hub: null as HubInfo | null,
  hubError: "",
  hubApps: [] as HubApp[],
  hubSel: 0,                // the circle the ▶ ◀ marker is on
  tilesShown: ["", ""] as string[],           // what each icon image last showed, so only changes are sent
  hubTexts: ["", "", "", ""] as string[],     // what the time box, status box, NOW line and marker last showed
  hubGen: 0,                // bumps with every hub page, so a picture sent to an older one isn't counted as shown
  hubSettled: true,         // the picked circle is drawn bright (after the pick rests 400 ms)
  hubPlain: false,          // pictures keep failing: the hub is a plain list until the glasses reconnect
  tileFails: 0,
  hubLive: false,           // the first round of loads is done (until then the badges come from the cache)
  cachedBadges: {} as Record<string, string>,
  feeds: {} as Record<string, { okAt: number | null; failedAt: number | null }>,
  battery: null as number | null,
  where: null as { lat: number; lon: number } | null,
  detail: "",
  appts: [] as Appointment[],
  tickets: [] as Ticket[],
  rows: [] as Row[],        // the list on screen, for picking the pressed one
  // What the lists on screen really show, for presses (a background refresh may hold back new rows).
  chatsShown: [] as Chat[],
  alertsShown: [] as Alert[],
  mailShown: [] as MailInfo["items"],
  staleTitle: "",           // the hint in a list's title when newer rows are waiting
  lastTouch: 0,             // Date.now() of the last touch, for sleep
  updated: "Loading…",
  place: "Valley" as Place,
  // voice
  step: "answer" as VoiceStep,
  recording: false,
  holdToTalk: true,         // false when started from the menu: press stops it
  chunks: [] as Uint8Array[],
  bytes: 0,
  heard: "",
  done: true,
  log: [] as string[],      // this conversation, newest last, for the voice page
  levels: [] as number[],   // how loud the mic was, window by window, for the level bar
  countdownEnd: 0,          // ms: when a hands-free command goes out
  // hands-free
  handsFree: false,
  catcher: new EarlyHearing(),
  turnId: "",               // this spoken turn; a late transcript or answer from an older one is dropped
  busy: false,              // a phrase is being transcribed
  awaitUntil: 0,            // until then, the next phrase needs no wake word
  countdown: 0,
  countdownTimer: 0 as ReturnType<typeof setInterval> | 0,
  homeTimer: 0 as ReturnType<typeof setTimeout> | 0,
  // spec sheets
  wantSpecName: false,      // the next words are a bowler's name (menu → Spec sheet, or "spec sheet" with no name)
  bowlers: [] as SpecBowler[],   // the "which one?" list
  spec: null as SpecSheet | null,
  specPart: 0,              // index into specParts(spec)
  spanMode: null as SpanMode | null,
  specBowler: null as SpecBowler | null,
  // changing a number on the sheet
  editFields: [] as EditField[],  // the "change a number" list
  editField: null as EditField | null,
  wheel: [] as WheelValue[],
  wheelAt: 0,
  editStep: "review" as "review" | "same" | "saving" | "saved" | "error",
  editNote: "",             // what went wrong, or how the save went
  changeAsked: "",          // a spoken change EDITH asked about; the answer is added to it
  // to-dos, from the EDITH Mac mini
  edithUrl: EDITH_DEFAULT_URL,
  edithCode: "",
  todos: null as Todo[] | null,  // null until loaded
  todoRows: [] as TodoRow[],
  todo: null as Todo | null,     // the one open on the "todo" page
  todoError: "",
  // the board (Punchlist's columns)
  board: null as Board | null,
  boardError: "",
  focus: 2 as Focus,             // the bright box on the board
  said: "",                      // a line for the board's top after a move, cleared on the next swipe
  cards: [] as Card[],           // the column on screen
  card: null as Card | null,     // the card open on the "card" page
  actions: [] as CardAction[],
  boardShown: [] as string[],
  layoutShown: "",
  dashTexts: [] as string[],     // the dashboard's boxes as last sent               // the page last rebuilt, so a refresh that changes nothing sends nothing    // what each board box last showed, so a swipe sends only changes
  // texts, from the Mac's copy of Messages
  chats: null as Chat[] | null,
  chatsError: "",
  convo: null as Conversation | null,   // the conversation open on the "chat" page
  replies: null as string[] | null,    // EDITH's three ideas; null while she thinks
  repliesError: "",
  replyActs: [] as ReplyAction[],
  convoGen: 0,                   // bumps on every open, so a late answer for another conversation is dropped
  dictating: false,              // the recording is Doug's own reply, not a question for EDITH
  sendStep: "ready" as SendStep,
  draft: { token: "", name: "", text: "" },
  sendNote: "",
  lastWish: "",                  // the last "show me…" already acted on
  chatFrom: "texts" as Page,     // where a conversation goes back to: Texts, Alerts or the page under a pop-up
  // alerts and the new-text pop-up
  seen: noSeen(),                // texts opened, and ones Doug said need no reply (kept on the phone)
  textsSince: "",                // the newest text at the last look; newer ones pop up
  notices: new Notices(),        // what's waiting to pop up (notify.ts)
  notice: null as Notice | null, // the one in the pop-up
  noticeOf: [1, 1] as [number, number],   // "1 of 3"
  noticeGen: 0,                  // bumps with every pop-up, so an old blink stops
  noticeTimer: 0 as ReturnType<typeof setTimeout> | 0,
  noticeBack: "hub" as Page,     // the page under the pop-up: "later" goes back to it
  noticeWoke: false,             // the pop-up lit a sleeping screen: it goes back to sleep after
  quietUntil: 0,                 // the quiet hour (quick panel): nothing pops up but reminders and appointments
  mailKnown: null as Set<number> | null,   // urgent emails already seen, so only new ones pop up
  apptNoticed: new Set<string>(),
  alerts: [] as Alert[],
  mail: null as MailInfo | null,
  mailError: "",
  todoFrom: "todos" as Page,     // where an open to-do goes back to: the list, or Alerts
  popups: true,                  // phone setting: new texts pop up while EDITH is open
  launchedFrom: "",              // "glassesMenu" when opened from the glasses' own menu
  // quick panel and head controls
  panelActs: [] as PanelAct[],
  headMode: "all" as HeadMode,   // phone setting: off / look up only / everything
  lastHeadOn: "all" as HeadMode,
  headSense: "normal" as HeadSense,
  headFlip: false,               // phone setting: his glasses' up and down are the other way round
  headTest: false,               // the phone's "Test head controls" is running: moves aren't acted on
  imuPace: 0,                    // what the motion sensor was last set to (0 = off)
  glanceFrom: "hub" as Page,     // where a press on the glance page goes back to
  glanceTimer: 0 as ReturnType<typeof setTimeout> | 0,
  glanceDown: 0,                 // since when he's been looking back down (ms)
  lastDataAt: 0,                 // the last shop/board load, for the checkpoint after a system overlay
  lastCheckpoint: 0,
  // sleep: a blank page after a while with no touch
  sleepAfter: SLEEP_DEFAULT,     // seconds, 0 = never
  asleep: false,
  sleepTimer: 0 as ReturnType<typeof setTimeout> | 0,
};

const hasEdith = () => !!app.edithCode || isDemo();
const edith = (): Edith => ({ url: app.edithUrl || EDITH_DEFAULT_URL, code: app.edithCode });

// A copy of each screen for the mirror page on the Mac (phone setting, off by default).
const mirror = new Mirror((shot) => sendMirror(edith(), shot));

// EDITH's answers read out loud on the phone, so they play in the AirPod (phone setting).
const voice = new Voice((words) => speakOnMac(edith(), words));
// How long each turn took goes to the Mac once the voice starts (or the answer shows).
const turnClock = new TurnClock();
const reportTurn = (turnId: string) => { const t = turnClock.report(turnId); if (t) sendTiming(edith(), { ...t }); };
const talk = (words: string, turnId = "") => {
  voice.say(words).then((who) => {
    if (!turnId) return;
    if (who) turnClock.mark(turnId, "spoke", voice.startedAt || Date.now());
    reportTurn(turnId);
  }).catch((err) => console.warn("EDITH voice:", err));
};

const work = createWorkTickets({
  bridge: () => app.bridge,
  edith: () => edith(),
  hasEdith,
  exit: () => show("hub"),
  active: () => app.page === "work" && !app.asleep,
  note: (msg) => { const n = document.querySelector<HTMLElement>("#workNote"); if (n) n.textContent = msg; },
  changed: () => { postTicketNotices(); if (app.page === "hub" && !app.asleep) redrawHub().catch((err) => console.warn("Hub:", err)); },
  holdPresses: () => holdPresses(600),
});

// Places and location reminders: the rules live on the Mac; see places.ts.
const places = createPlaces({
  location: async () => app.bridge?.getAppLocation({ accuracy: AppLocationAccuracy.Medium, timeoutMs: 8000 }) ?? null,
  api: { places: () => loadPlaces(edith()), save: (fix) => savePlace(edith(), fix), where: (fix) => sendWhere(edith(), fix),
    reminders: () => loadReminders(edith()), seen: (id) => reminderSeen(edith(), id) },
  ready: hasEdith,
  popUp: (item) => popPlace(item),
  changed: () => { if (app.asleep) return; if (app.page === "hub") redrawHub().catch(() => {}); else if (app.page === "alerts") refresh("alerts").catch(() => {}); },
  store: { get: async (k) => (await app.bridge?.getLocalStorage(k)) || "", set: async (k, v) => { await app.bridge?.setLocalStorage(k, v); } },
});

function menu() {
  return {
    menuItems: [
      { itemName: "Talk to EDITH", itemID: 1 },
      { itemName: "Spec sheet", itemID: 5 },
      { itemName: app.handsFree ? "Stop hands-free" : "Start hands-free", itemID: 4 },
      { itemName: "Refresh", itemID: 2 },
      { itemName: "Switch house", itemID: 3 },
    ],
  };
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function text(id: number, name: string, y: number, h: number, content: string, capture = 0, extra = {}) {
  return { xPosition: 0, yPosition: y, width: W, height: h, containerID: id, containerName: name, content, isEventCapture: capture, paddingLength: 4, ...extra };
}

// Pro Shop's list under the dashboard boxes. Only two lines, so both sit on
// screen with room to spare (the glasses cut off a list's last line when it
// fills its box to the bottom edge). To-do lives on the hub, not here, and
// talking to EDITH is a hold anywhere (or the menu).
const NAV = ["▶ All appointments", "▶ All tickets"];

const clock = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const holdHint = () => (!hasEdith() ? "Set code on phone" : app.handsFree ? '● Say "Hey EDITH"' : "Hold: EDITH");

function headLine(): string {
  return `${clock()} · ${longDate(shopToday())} · ${app.place}   ${holdHint()}`;
}

// ---------------------------------------------------------------------------
// The hub
// ---------------------------------------------------------------------------

function currentApps(): HubApp[] {
  const today = shopToday();
  const loaded = app.updated !== "Loading…" && !app.updated.startsWith("Couldn't");
  const shop = app.updated === "Loading…" ? "" : loaded ? shopSummary(app.appts, app.tickets, app.place, today) : "offline";
  const shopToday_ = loaded ? Number(/^(\d+)/.exec(shop)?.[1] ?? 0) : null;
  const todosOpen = app.todos ? app.todos.filter((t) => !t.done).length : app.hub?.todosOpen ?? null;
  const w = work.summary();
  return hubGrid({ shop, shopToday: shopToday_, work: w, workMine: Number(/^(\d+) mine/.exec(w)?.[1] ?? 0) || null,
    todosOpen, hasEdith: hasEdith(), textsUnread: unreadChats(app.chats), alerts: hasEdith() || isDemo() ? currentAlerts().length : null,
    alertTop: app.alerts[0]?.label.replace(/^● /, ""), mailNew: app.mail ? app.mail.items.filter((m) => m.urgent).length : null,
    mailAccounts: app.mail ? app.mail.accounts : null }).map((a) => (!app.hubLive && !a.badge && app.cachedBadges[a.id] ? { ...a, badge: app.cachedBadges[a.id] } : a));
}

function currentAlerts(): Alert[] {
  app.alerts = buildAlerts({ chats: app.chats, seen: app.seen, todos: app.todos, appts: app.appts, place: app.place, mail: app.mail,
    now: new Date(), today: shopToday(), nowTime: shopNowTime(), reminders: places.items() });
  return app.alerts;
}

const hubTime = () => timeBox(clock(), longDate(shopToday()), app.hubApps[app.hubSel]);
const hubStatus = () => statusBox(app.hub, app.battery, app.hubError, hasEdith());

// Is each feed fresh? For the NOW line's "All clear" (now.ts).
function feedDone(name: string, ok: boolean) {
  const f = app.feeds[name] ??= { okAt: null, failedAt: null };
  if (ok) { f.okAt = Date.now(); f.failedAt = null; } else if (f.failedAt === null) f.failedAt = Date.now();
}
function feedList(): Feed[] {
  const f = (name: string, setUp: boolean, everyMs: number): Feed => ({ name, setUp, everyMs, okAt: app.feeds[name]?.okAt ?? null, failedAt: app.feeds[name]?.failedAt ?? null });
  return [f("Shop", true, 60000), f("Texts", hasEdith(), TEXTS_EVERY_MS), f("Email", hasEdith() && (app.mail?.accounts ?? 1) > 0, MAIL_EVERY_MS),
    f("To-do", hasEdith(), 60000), f("Mac", hasEdith(), HUB_EVERY_MS)];
}
const hubNow = () => {
  const list = app.alerts;
  return nowLine({ top: list[0]?.label.replace(/^● /, ""), count: list.length, feeds: feedList(), now: Date.now() });
};

// Doug's sketch: a time/date box and a status box on top, the NOW line, then
// two rows of four round app icons. The icons are two pictures that don't
// depend on which one is picked; the pick is the ▶ ◀ marker, a text box of
// four lines over them, so a swipe is one text call. When the pick has
// rested 400 ms, the picked circle brightens ("settles"). The marker box takes
// the touches (a swipe on text that can't scroll comes in as up or down).
const HUB = { time: 1, status: 2, now: 3, mark: 4, img: [10, 11] };
function hubPage() {
  app.hubApps = currentApps();
  app.hubGen++;
  app.tilesShown = ["", ""];   // a rebuilt page starts with empty images
  app.hubSettled = false;
  if (app.hubPlain) return plainHubPage();
  app.hubTexts = [hubTime(), hubStatus(), hubNow(), hubMarker(app.hubSel)];
  const box = (id: number, name: string, x: number, content: string, capture: number) => ({
    // Three lines (81 px) plus padding and border must fit, or a swipe scrolls the box instead of moving the pick.
    xPosition: x, yPosition: 0, width: 284, height: 96, containerID: id, containerName: name, content,
    isEventCapture: capture, borderWidth: 1, borderColor: 8, borderRadius: 8, paddingLength: 4,
  });
  return {
    containerTotalNum: 6,
    // Every container has its own z-order (all or none), the marker on top of the pictures.
    imageObject: [0, 1].map((i) => ({
      xPosition: i * TILE_W, yPosition: H - TILE_H, width: TILE_W, height: TILE_H, containerID: HUB.img[i], containerName: `tile${i}`,
      zOrderIndex: i,
    })),
    textObject: [
      { ...box(HUB.time, "htime", 0, app.hubTexts[0], 0), zOrderIndex: 2 },
      { ...box(HUB.status, "hstatus", 292, app.hubTexts[1], 0), zOrderIndex: 3 },
      { ...text(HUB.now, "hnow", 100, 40, app.hubTexts[2], 0), textColor: 3, paddingLength: 6, zOrderIndex: 4 },
      // Over the pictures: the circles sit on its first and fourth lines. It
      // takes the touches: its lines are short and it never scrolls, so a
      // swipe always comes in as up or down (a box that can scroll would
      // scroll instead).
      { ...text(HUB.mark, "hmark", H - TILE_H + 24 - 13 - 4, 4 * 27 + 10, app.hubTexts[3], 1), paddingLength: 4, zOrderIndex: 5 },
    ],
    menuObject: menu(),
  };
}

// When the glasses keep refusing the pictures: the eight apps as a plain list.
function plainHubPage() {
  app.hubTexts = [hubTime(), "", "", ""];
  return {
    containerTotalNum: 2,
    textObject: [text(HUB.time, "title", 0, 32, `${clock()} · ${longDate(shopToday())} · double: panel`, 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32, containerID: 5, containerName: "apps", isEventCapture: 1,
      itemContainer: { itemCount: app.hubApps.length, isItemSelectBorderEn: 1,
        itemName: app.hubApps.map((a) => fitItem(`${a.name}${a.badge ? ` (${a.badge})` : ""}${a.detail ? ` · ${a.detail}` : ""}`)) },
    }],
    menuObject: menu(),
  };
}

// The icon pictures: sent only when their look changed. With `settle`, the
// picked circle is drawn bright (and the other picture, if it still shows an
// old pick, plain). A picture that was overtaken by a newer page or picture
// isn't counted as shown.
let settleTimer: ReturnType<typeof setTimeout> | 0 = 0;
async function sendTiles(settle = app.hubSettled) {
  if (!app.bridge || app.page !== "hub" || app.asleep || app.hubPlain) return;
  const gen = app.hubGen;
  const jobs = ([0, 1] as const).map(async (i) => {
    const apps = imageApps(app.hubApps, i);
    const sel = settle ? selInImage(app.hubSel, i) : -1;
    // Before it settles, a picture that shows the old pick bright keeps it (the marker says where the pick is).
    if (!settle && app.tilesShown[i] && JSON.parse(app.tilesShown[i])[1] !== -1 && sameApps(app.tilesShown[i], apps)) return;
    const key = JSON.stringify([apps.map((a) => [a.id, a.badge, a.label]), sel]);
    if (app.tilesShown[i] === key) return;
    const r = String(await app.bridge!.updateImageRawData({ containerID: HUB.img[i], containerName: `tile${i}`, imageData: tileBytes(apps, sel, key) } as never));
    if (r === "superseded") return;   // a newer page or picture took its place
    if (r !== "success") {
      console.warn(`Hub icons ${i}:`, r);
      if (++app.tileFails >= 2 && !app.hubPlain) { app.hubPlain = true; if (app.page === "hub") await show("hub"); }
      return;
    }
    app.tileFails = 0;
    if (gen === app.hubGen) app.tilesShown[i] = key;
  });
  await Promise.all(jobs);
}
const sameApps = (key: string, apps: HubApp[]) => JSON.stringify(JSON.parse(key)[0]) === JSON.stringify(apps.map((a) => [a.id, a.badge, a.label]));

/** After a swipe: the marker first (one call), then the time box; after 400 ms at rest, the bright circle. */
async function moveHubPick() {
  app.hubSettled = false;
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    settleTimer = 0;
    if (app.page !== "hub" || app.asleep) return;
    app.hubSettled = true;
    sendTiles(true).catch((err) => console.warn("Hub icons:", err));
  }, 400);
  if (app.hubPlain) return;
  await Promise.all([upHub(3, HUB.mark, "hmark", hubMarker(app.hubSel)), upHub(0, HUB.time, "htime", hubTime())]);
}

function upHub(i: number, id: number, name: string, content: string) {
  if (app.hubTexts[i] === content) return;
  app.hubTexts[i] = content;
  return app.bridge!.textContainerUpgrade({ containerID: id, containerName: name, content } as never);
}

// In place: only the boxes and icons whose words or look changed.
async function redrawHub() {
  if (!app.bridge || app.page !== "hub" || app.asleep) return;
  const before = JSON.stringify(app.hubApps.map((a) => [a.name, a.badge, a.detail]));
  app.hubApps = currentApps();
  if (app.hubPlain) {
    if (JSON.stringify(app.hubApps.map((a) => [a.name, a.badge, a.detail])) !== before) await refresh("hub");
    return;
  }
  saveHubCache();
  await Promise.all([upHub(0, HUB.time, "htime", hubTime()), upHub(1, HUB.status, "hstatus", hubStatus()),
    upHub(2, HUB.now, "hnow", hubNow()), sendTiles()]);
}

// The last hub data (weather, credits, battery, counts; no names or texts),
// kept on the phone so the hub paints at once on the next start.
let hubCacheKept = "";
function saveHubCache() {
  if (!app.hubLive) return;
  const cache = JSON.stringify({ hub: app.hub ? { credits: app.hub.credits, weather: app.hub.weather, todosOpen: app.hub.todosOpen } : null,
    battery: app.battery, badges: Object.fromEntries(app.hubApps.map((a) => [a.id, a.badge])) });
  if (cache === hubCacheKept) return;
  hubCacheKept = cache;
  app.bridge?.setLocalStorage("hubcache", cache).catch(() => {});
}
function readHubCache(raw: string) {
  try {
    const c = JSON.parse(raw || "{}") as { hub?: HubInfo | null; battery?: number | null; badges?: Record<string, string> };
    if (c.hub) app.hub = c.hub;
    if (typeof c.battery === "number") app.battery = c.battery;
    app.cachedBadges = c.badges ?? {};
    hubCacheKept = raw;
  } catch { /* nothing kept yet */ }
}

async function loadHubData() {
  if (!hasEdith()) return;
  loadChatsData(false).then(() => redrawHub()).catch(() => {});
  try {
    app.hub = await loadHub(edith(), app.where);
    app.hubError = "";
    feedDone("Mac", true);
  } catch (err) {
    app.hubError = (err as Error).message;
    feedDone("Mac", false);
    console.warn("Hub:", app.hubError);
  }
  await redrawHub();
}

// Where the phone is, for the weather. Without permission the Mac's own spot is used.
async function loadWhere() {
  try {
    const loc = await app.bridge?.getAppLocation();
    if (loc && Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude)) app.where = { lat: loc.latitude, lon: loc.longitude };
  } catch (err) {
    console.warn("Location:", (err as Error).message);
  }
}

async function openApp(id: HubApp["id"]) {
  if (id === "alerts") return openAlerts();
  if (id === "email") return openMail();
  if (id === "shop") return show("dash");
  if (id === "work") return openWork();
  if (id === "todo") return openTodos();
  if (id === "texts") return openTexts();
  await show("voice");
  newConversationIfDone();
  if (id === "spec") app.wantSpecName = true;
  return startRecording(false);
}

// ---------------------------------------------------------------------------
// The quick panel: double press on the home screen. A native list, so the
// highlight moves on the glasses with no call at all.
// ---------------------------------------------------------------------------

const quietLeft = () => app.quietUntil > Date.now();
function panelPage() {
  const until = new Date(app.quietUntil).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(/\s?([AP])M$/, "");
  const rows: [PanelAct, string][] = [
    ["alerts", `Alerts (${currentAlerts().length})`],
    ["quiet", quietLeft() ? `Quiet until ${until} · turn off` : "Quiet for 1 hour"],
    ["head", `Head controls: ${app.headMode === "off" ? "off" : "on"}`],
    ["handsfree", `Hands-free: ${app.handsFree ? "on" : "off"}`],
    ["refresh", "Refresh everything"],
    ["blank", "Blank the screen"],
    ["exit", "Exit EDITH"],
  ];
  app.panelActs = rows.map((r) => r[0]);
  return listOf(`QUICK PANEL · ${clock()} · double: back`, rows.map((r) => r[1]));
}

async function onPanel(act: PanelAct | undefined) {
  if (!act) return;
  if (act === "alerts") return openAlerts();
  if (act === "quiet") {
    app.quietUntil = quietLeft() ? 0 : Date.now() + 3600000;
    await app.bridge?.setLocalStorage("quietUntil", String(app.quietUntil));
    if (!app.quietUntil) kickNotices();
    return show("panel");
  }
  if (act === "head") {
    if (app.headMode !== "off") app.lastHeadOn = app.headMode;
    app.headMode = app.headMode === "off" ? app.lastHeadOn : "off";
    await app.bridge?.setLocalStorage("headMode", app.headMode);
    syncPhone();
    syncImu();
    return show("panel");
  }
  if (act === "handsfree") return setHandsFree(!app.handsFree);
  if (act === "refresh") {
    loadHubData(); work.load(false); loadMailData(false); pollTexts().catch(() => {});
    await loadData(false);
    return show("hub");
  }
  if (act === "blank") { app.page = "hub"; await goToSleep(true); return app.asleep ? undefined : show("hub"); }
  if (act === "exit") {
    // Choosing it here is the confirmation, so no exit dialog (cancelling that can stop pictures until a restart).
    await app.bridge?.imuControl(false).catch(() => {});
    await app.bridge?.audioControl(false).catch(() => {});
    return app.bridge?.shutDownPageContainer(0);
  }
}

// ---------------------------------------------------------------------------
// Glance: while the lenses are blank, looking up lights a calm page (a big
// clock, the date, the weather, the NOW line, how many alerts). Looking back
// down for 2 s, or 8 s in all, blanks it again. Press: where he was.
// Double press: home. 1 page + 1 picture.
// ---------------------------------------------------------------------------

function glancePage() {
  const w = app.hub?.weather && !("error" in app.hub.weather) ? app.hub.weather : null;
  const n = currentAlerts().length;
  return {
    containerTotalNum: 3,
    imageObject: [{ xPosition: 0, yPosition: 0, width: CLOCK_W, height: CLOCK_H, containerID: 30, containerName: "gclock" }],
    textObject: [
      plain(31, "gside", 296, 10, W - 296, 130, `${longDate(shopToday())}\n${w ? `${w.temp}° ${w.sky}\n${w.high}°/${w.low}°` : ""}`, { isEventCapture: 1 }),
      plain(32, "gnow", 0, 150, W, 100, `${hubNow()}\n${n ? `${n} alert${n > 1 ? "s" : ""} · press: back to where you were` : "Press: back to where you were"}`,
        { textColor: 3 }),
    ],
    menuObject: menu(),
  };
}

async function showGlance() {
  if (!app.bridge || !app.asleep) return;
  app.glanceFrom = app.page;
  app.asleep = false;
  app.page = "glance";
  app.layoutShown = "";
  app.glanceDown = 0;
  await app.bridge.rebuildPageContainer(glancePage() as never);
  await app.bridge.updateImageRawData({ containerID: 30, containerName: "gclock", imageData: clockBytes(clock()) } as never);
  if (app.glanceTimer) clearTimeout(app.glanceTimer);
  app.glanceTimer = setTimeout(() => { endGlance().catch(() => {}); }, 8000);
  syncImu();
}

/** Back to blank, where he was. */
async function endGlance() {
  if (app.glanceTimer) clearTimeout(app.glanceTimer);
  app.glanceTimer = 0;
  if (app.page !== "glance") return;
  app.page = app.glanceFrom;
  await goToSleep(true);
  if (!app.asleep) await show(app.page);
}

function leaveGlance() {
  if (app.glanceTimer) clearTimeout(app.glanceTimer);
  app.glanceTimer = 0;
}

// ---------------------------------------------------------------------------
// Head controls (head.ts finds the moves). A nod opens, a tilt goes back;
// neither ever sends, saves, ticks off or talks to EDITH. The motion sensor
// runs only when it can do something: asleep (slow, for looking up), and
// awake only on pages where a nod or tilt does something. Off while
// recording, and when EDITH closes.
// ---------------------------------------------------------------------------

const head = new HeadDetector();
const HEAD_PAGES: Page[] = ["notice", "spec", "detail", "voice", "glance"];

function imuWanted(): number {
  if (app.headTest) return 100;
  if (app.page === "glance") return 100;
  if (app.headMode === "off" || app.recording || (app.page === "work" && work.busy())) return 0;
  if (app.asleep) return 200;
  if (app.headMode !== "all" || !HEAD_PAGES.includes(app.page)) return 0;
  if (app.page === "voice" && !(app.step === "answer" || app.step === "error" || (app.step === "confirm" && app.countdown > 0))) return 0;
  return 100;
}

function syncImu(force = false) {
  const want = imuWanted();
  if (!app.bridge || (!force && want === app.imuPace)) return;
  if (want && !app.imuPace) head.reset();   // a fresh start: the resting pose is found again
  app.imuPace = want;
  app.bridge.imuControl(want > 0, (want || undefined) as never).catch((err) => console.warn("Motion sensor:", err));
}

function onImu(d: { x?: number; y?: number; z?: number }) {
  head.sense = app.headSense;
  head.flip = app.headFlip;
  const e = head.feed({ x: d.x, y: d.y, z: d.z, t: performance.now() });
  if (app.headTest) return headReadout(e);
  if (app.page === "glance") {
    if (!app.glanceTimer) return;   // a touch kept it on
    // Looking back down for 2 s blanks it again.
    if (head.fromRest < 6) { app.glanceDown ||= performance.now(); if (performance.now() - app.glanceDown > 2000) endGlance().catch(() => {}); }
    else app.glanceDown = 0;
    return;
  }
  if (!e) return;
  if (e === "lookup") { if (app.asleep && app.headMode !== "off") showGlance().catch((err) => console.warn("Glance:", err)); return; }
  if (app.headMode !== "all" || app.asleep) return;
  armSleep();
  onHead(e).catch((err) => console.warn("Head:", err));
}

async function onHead(e: HeadEvent) {
  if (e === "nod") {
    if (app.page === "notice" && app.notice) return openNotice(app.notice);
    // A spec sheet: the next part, never into "change a number".
    if (app.page === "spec" && app.spec) {
      const parts = specParts(app.spec.snapshot);
      if (app.specPart % parts.length < parts.length - 1) return onSpecGesture("press");
      return;
    }
    if (app.page === "voice" && app.step === "answer" && app.done) return show(app.back);
    return;
  }
  // Tilt: back, later, stop. Not on home.
  if (app.page === "notice") return dismissNotice();
  if (app.page === "voice" && app.step === "confirm" && app.countdown > 0) {
    stopCountdown();
    app.heard = "";
    app.step = "answer";
    return app.log.length ? refreshVoice() : show(app.back);
  }
  if (app.page === "voice" && (app.step === "answer" || app.step === "error")) return show(app.back);
  if (app.page === "spec") return show(app.root);
  if (app.page === "detail") return show(app.back);
}

// The phone's "Test head controls": live angles and what was seen.
let headSaw = "";
function headReadout(e: HeadEvent | null) {
  if (e) headSaw = `Saw a ${e === "lookup" ? "look up" : e}`;
  const box = document.querySelector<HTMLElement>("#headReadout");
  if (box) box.textContent = `Up/down ${head.pitch.toFixed(0)}° (from rest ${head.fromRest.toFixed(0)}°) · Ear to shoulder ${head.roll.toFixed(0)}°  ${headSaw}`;
}

// After a system overlay (the glasses' menu) opens or closes: cheap checks.
async function checkpoint() {
  if (Date.now() - app.lastCheckpoint < 600) return;
  app.lastCheckpoint = Date.now();
  if (app.handsFree) app.bridge?.audioControl(true, AudioInputSource.Glasses).catch(() => {});
  syncImu(true);
  if (Date.now() - app.lastDataAt > 60000) loadData().catch(() => {});
}

/** The glasses came back: draw the page again (with its pictures), re-arm the mic and the sensor. */
async function reconnected() {
  app.tileFails = 0;
  if (app.hubPlain) app.hubPlain = false;
  if (app.handsFree || app.recording) app.bridge?.audioControl(true, AudioInputSource.Glasses).catch(() => {});
  app.imuPace = -1;
  if (app.asleep) { app.asleep = false; await goToSleep(true); }
  else await show(app.page === "glance" ? app.glanceFrom : app.page);
  syncImu(true);
}

async function openWork() {
  if (app.asleep) app.asleep = false;
  armSleep();
  clearHomeTimer();
  dropNotice();
  app.page = "work";
  await work.enter();
}

function dashPage() {
  const today = shopToday();
  const box = (id: number, name: string, x: number, content: string) => ({
    xPosition: x, yPosition: 34, width: 286, height: 156, containerID: id, containerName: name, content,
    isEventCapture: 0, borderWidth: 1, borderColor: 6, borderRadius: 6, paddingLength: 6,
  });
  const loading = app.updated === "Loading…";
  const items = NAV;
  return {
    containerTotalNum: 4,
    textObject: [
      text(1, "head", 0, 32, headLine(), 0, { textColor: 4 }),
      box(2, "appts", 0, loading ? "Loading…" : dashAppointments(app.appts, app.place, today)),
      box(3, "tickets", 290, loading ? "" : dashTickets(app.tickets, app.place, today)),
    ],
    listObject: [{
      xPosition: 0, yPosition: 194, width: W, height: 88,
      containerID: 4, containerName: "nav", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

function listPage(which: ListPage) {
  const today = shopToday();
  app.rows = which === "appts" ? appointmentRows(app.appts, app.place, today) : ticketRows(app.tickets, app.place, today);
  const title = which === "appts" ? `ALL APPOINTMENTS · ${app.place} · next 2 weeks` : `ALL OPEN TICKETS · ${app.place}`;
  const items = app.rows.map((r) => r.label);
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, title, 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

function todosPage() {
  const today = shopToday();
  app.todoRows = !hasEdith() ? [{ label: "Set the glasses code on your phone" }]
    : app.todos ? todoRows(app.todos, today)
    : [{ label: app.todoError ? `Couldn't load: ${app.todoError}` : "Loading…" }];
  const open = app.todos ? app.todos.filter((t) => !t.done).length : 0;
  const title = `TO-DO${app.todos ? ` · ${open} open` : ""} · press to open · double: back`;
  const items = app.todoRows.map((r) => r.label);
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, title, 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

// The board: a title line, the to-do list strip, then four columns side by
// side. The bright box is what a press opens; swipes move it. The title line
// takes the touches (a swipe on text with nothing to scroll comes in as up
// or down).
// The board's six boxes: what each says and how bright it is. A swipe only
// changes words and brightness, so it's sent in place instead of rebuilding
// the page (a rebuild redraws every box and flickers). The bright box has a
// ▶ and full-brightness words; borders stay the same on every box.
function boardTexts() {
  const note = !hasEdith() ? "Set the glasses code on your phone" : app.boardError ? `Couldn't load: ${app.boardError}` : "";
  const on = (f: number) => app.focus === f;
  return [
    // The header stays the same while the box moves (▶ and brightness show where it is), so a swipe is two calls, not three.
    { id: 1, name: "bhead", content: app.said ? boardHead(app.focus, app.said) : "TO-DO BOARD · swipe to move · press: open", textColor: 3 },
    { id: 2, name: "strip", content: `${on(0) ? "▶ " : ""}${stripBox(app.todos, note || app.todoError)}`, textColor: on(0) ? 4 : 2 },
    ...[1, 2, 3, 4].map((f) => ({ id: 10 + f, name: `col${f}`,
      content: `${on(f) ? "▶ " : ""}${columnBox(app.board, f as Focus, note)}`, textColor: on(f) ? 4 : 2 })),
  ];
}

function boardPage() {
  const t = boardTexts();
  app.boardShown = t.map((x) => `${x.textColor}|${x.content}`);
  const frame = { borderWidth: 1, borderColor: 10 };
  const colW = 141, gap = 4, top = 80;
  return {
    containerTotalNum: 6,
    textObject: [
      // The header takes the swipes. It must fit without scrolling, or the
      // first swipe after a change of direction only scrolls it and is lost.
      text(1, "bhead", 0, 30, t[0].content, 1, { textColor: t[0].textColor, paddingLength: 1 }),
      box(2, "strip", 0, 32, W, 44, t[1].content, { ...frame, textColor: t[1].textColor }),
      ...[1, 2, 3, 4].map((f) => box(10 + f, `col${f}`, (f - 1) * (colW + gap), top, colW, H - top,
        t[1 + f].content, { ...frame, textColor: t[1 + f].textColor, paddingLength: 5 })),
    ],
    menuObject: menu(),
  };
}

// In place: only the boxes whose words or brightness changed.
async function redrawBoard() {
  if (!app.bridge || app.page !== "board" || app.asleep) return;
  const t = boardTexts();
  const jobs = t.map((x, i) => {
    const key = `${x.textColor}|${x.content}`;
    if (app.boardShown[i] === key) return;
    app.boardShown[i] = key;
    return app.bridge!.textContainerUpgrade({ containerID: x.id, containerName: x.name, content: x.content, textColor: x.textColor } as never);
  });
  await Promise.all(jobs);
}

function columnPage() {
  const today = shopToday();
  const f = app.focus === 0 ? 2 : app.focus;
  const { shown, rows } = capRows(app.board ? cardsIn(app.board, columnOf(f).status) : [], (c) => cardLabel(c, today));
  app.cards = shown;
  const items = shown.length ? rows : ["Nothing in this column"];
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, app.board ? columnTitle(f, app.board) : "", 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

// A card: what's on it up top, then a list of what to do with it.
function cardPage() {
  const c = app.card!;
  const { shown, rows: items } = capRows(cardActions(c), (a) => a.label);
  app.actions = shown;
  return {
    containerTotalNum: 2,
    textObject: [box(1, "card", 0, 0, W, 86, cardText(c, shopToday()))],
    listObject: [{
      xPosition: 0, yPosition: 90, width: W, height: H - 90,
      containerID: 2, containerName: "acts", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

function todoPage() {
  const row = app.todoRows.find((r) => r.todo?.id === app.todo?.id);
  const body = row?.detail || app.todo?.title || "";
  return { containerTotalNum: 1, textObject: [text(6, "todo", 0, H, fitPage(`${body}\nDouble: back`), 1)], menuObject: menu() };
}

function detailPage() {
  return { containerTotalNum: 1, textObject: [text(4, "detail", 0, H, fitPage(`${app.detail}\n\n(press to go back)`), 1)], menuObject: menu() };
}

// The pop-up holds about five lines: the latest exchange (its end, if long) and what to do next.
const POP_CHARS = 230;
function voiceText(): string {
  let convo = app.log.slice(-2).join("\n");
  const busyFor = Date.now() - motion.since;
  const prompt = {
    listening: (app.wantSpecName ? "Spec sheet: say the bowler's name\n" : "")
      + `${app.holdToTalk ? "● Listening… release to send" : "● Listening… press when done"}  ${levelBar(app.levels)}\nDouble: cancel`,
    hearing: `Hearing that  ${thinkingDots(motion.tick, busyFor)}`,
    waiting: "● EDITH is listening…",
    confirm: app.countdown > 0
      ? `"${app.heard}"\n\n${countdownBar(app.countdownEnd - Date.now(), COUNTDOWN * 1000)} Press: send now · Double: stop`
      : `"${app.heard}"\n\nPress: send · Hold: say again · Double: drop it`,
    thinking: `"${app.heard}"\n\nEDITH is on it  ${thinkingDots(motion.tick, busyFor)}\nDouble: go back, the answer pops up`,
    answer: !app.done
      ? (app.handsFree ? "Just answer, or hold to talk" : "Hold to answer")
      : (app.handsFree ? 'Press: back · "Hey EDITH" for more' : "Press: back · Hold: something else"),
    error: "Press: back · Hold: try again",
  }[app.step].replace("\n\n", "\n");
  const room = POP_CHARS - prompt.length;
  if (convo.length > room) convo = room > 20 ? `…${convo.slice(-(room - 1))}` : "";
  return convo ? `${convo}\n${prompt}` : prompt;
}

// Talking to EDITH pops up over the bottom of whatever is on screen. The
// glasses draw boxes see-through, so the parts of the page underneath that
// the pop-up would cover are left out; what's above it (the clock, the
// weather and credits, a list's title) stays, dimmed and unable to take
// touches. Every container gets a z-order (the SDK wants all or none).
const POP = { id: 20, name: "voice", x: 6, y: 134, w: W - 12, h: H - 136 };

type Layout = { containerTotalNum: number; textObject?: object[]; listObject?: object[]; imageObject?: object[]; menuObject?: unknown };

function pageLayout(page: Page): Layout | null {
  switch (page) {
    case "hub": return hubPage();
    case "dash": return dashPage();
    case "appts": case "tickets": return listPage(page);
    case "detail": return detailPage();
    case "spec": return specPage();
    case "pick": return pickPage();
    case "specedit": return specEditPage();
    case "specwheel": return specWheelPage();
    case "specreview": return specReviewPage();
    case "todos": return todosPage();
    case "todo": return todoPage();
    case "board": return boardPage();
    case "column": return columnPage();
    case "card": return app.card ? cardPage() : boardPage();
    case "work": return work.layout() as Layout | null;
    case "texts": return textsPage();
    case "chat": return app.convo ? chatPage() : textsPage();
    case "textsend": return textSendPage();
    case "alerts": return alertsPage();
    case "mail": return mailPage();
    case "panel": return panelPage();
    case "glance": return glancePage();
    default: return null;
  }
}

function voicePage(content = voiceText()): Layout {
  voiceShown = content;
  const pop = { xPosition: POP.x, yPosition: POP.y, width: POP.w, height: POP.h, containerID: POP.id, containerName: POP.name,
    content, isEventCapture: 1, borderWidth: 2, borderColor: 15, borderRadius: 10, paddingLength: 8 };
  return overPage([pop], []);
}

// A pop-up's parts drawn over the top of the page underneath (app.back).
function overPage(popTexts: object[], popImages: object[]): Layout {
  const under = app.back === "notice" || app.back === "voice" ? null : pageLayout(app.back);
  let z = 0;
  // Underneath: no touches, and text dimmed so the pop-up stands out.
  const quiet = (o: object, dim: boolean) => {
    const c = o as Record<string, unknown>;
    return { ...c, isEventCapture: 0, zOrderIndex: z++, ...(dim ? { textColor: Math.min(Number(c.textColor ?? 4), 2) } : {}) };
  };
  const above = (o: object) => { const c = o as { yPosition?: number; height?: number }; return (c.yPosition ?? 0) + (c.height ?? 0) <= POP.y; };
  const lists = (under?.listObject || []).filter(above).map((c) => quiet(c, false));
  const texts = (under?.textObject || []).filter(above).map((c) => quiet(c, true));
  const images = (under?.imageObject || []).filter(above).map((c) => ({ ...(c as object), zOrderIndex: z++ }));
  // Every container gets its own z-order (the SDK wants all or none).
  const mine = popTexts.map((c) => ({ ...c, zOrderIndex: z++ }));
  const myImages = popImages.map((c) => ({ ...c, zOrderIndex: z++ }));
  return {
    containerTotalNum: lists.length + texts.length + images.length + mine.length + myImages.length,
    textObject: [...texts, ...mine],
    ...(lists.length ? { listObject: lists } : {}),
    ...(images.length || myImages.length ? { imageObject: [...images, ...myImages] } : {}),
    menuObject: menu(),
  };
}

// The pop-up for a notice: an empty frame, the blinking icon at its left
// edge, and the words in a borderless box beside it (that box takes the touches).
const NOTE = { frame: 20, icon: 21, words: 22 };
function noticePage(): Layout {
  const n = app.notice!;
  const canReply = n.kind === "text" && !!app.chats?.find((c) => c.id === n.chatId)?.canReply;
  const frame = { xPosition: POP.x, yPosition: POP.y, width: POP.w, height: POP.h, containerID: NOTE.frame, containerName: "nframe",
    content: " ", isEventCapture: 0, borderWidth: 2, borderColor: 15, borderRadius: 10, paddingLength: 0 };
  const words = { xPosition: POP.x + 56, yPosition: POP.y + 4, width: POP.w - 62, height: POP.h - 8, containerID: NOTE.words,
    containerName: "nwords", content: noticeWords(n, app.noticeOf[0], app.noticeOf[1], canReply), isEventCapture: 1, paddingLength: 6 };
  const icon = { xPosition: POP.x + 10, yPosition: POP.y + 14, width: NOTICE_ICON, height: NOTICE_ICON, containerID: NOTE.icon, containerName: "nicon" };
  return overPage([frame, words], [icon]);
}

// ---------------------------------------------------------------------------
// Spec sheet pages
// ---------------------------------------------------------------------------

function box(id: number, name: string, x: number, y: number, w: number, h: number, content: string, extra = {}) {
  return { xPosition: x, yPosition: y, width: w, height: h, containerID: id, containerName: name, content,
    isEventCapture: 0, borderWidth: 1, borderColor: 6, borderRadius: 6, paddingLength: 6, ...extra };
}

function plain(id: number, name: string, x: number, y: number, w: number, h: number, content: string, extra = {}) {
  return { xPosition: x, yPosition: y, width: w, height: h, containerID: id, containerName: name, content,
    isEventCapture: 0, paddingLength: 4, ...extra };
}

const PART_NAMES: Record<SpecPart, string> = { fingers: "FINGERS", span: "SPAN", thumb: "THUMB" };

function currentPart(): SpecPart {
  const parts = specParts(app.spec!.snapshot);
  return parts[app.specPart % parts.length];
}

function specHead(): string {
  const parts = specParts(app.spec!.snapshot);
  return `${PART_NAMES[currentPart()]} ${app.specPart % parts.length + 1}/${parts.length} · ${specTitle(app.spec!)}`;
}

function specHint(): string {
  const parts = specParts(app.spec!.snapshot);
  const last = app.specPart % parts.length === parts.length - 1;
  return `Tap: ${last ? "change" : parts[app.specPart % parts.length + 1]} ▶ · Double: back`;
}

// The part on screen, laid out like the paper sheet. A line of text is about
// 27px tall; a box shorter than its lines plus padding shows a scroll bar
// (and the box that takes gestures would scroll instead of switching), so
// every box is sized to fit. The hint line at the bottom catches the
// gestures: press, double press, and on the span part swipes.
function specPage() {
  const s = app.spec!.snapshot;
  const part = currentPart();
  const head = plain(1, "head", 0, 0, W, 30, specHead(), { textColor: 3, paddingLength: 1 });
  let boxes: object[];
  if (part === "fingers") {
    // Reverse / lateral / forward columns outside, the holes inside, the
    // bridge between them: middle finger on the left, ring on the right.
    boxes = [
      box(2, "mpitch", 0, 32, 104, 218, fingerPitch(s, "middle")),
      box(3, "mhole", 108, 32, 172, 150, fingerHole(s, "middle"), { borderRadius: 20 }),
      box(4, "rhole", 296, 32, 172, 150, fingerHole(s, "ring"), { borderRadius: 20 }),
      box(5, "rpitch", 472, 32, 104, 218, fingerPitch(s, "ring")),
      box(6, "bridge", 180, 184, 216, 66, fingerMiddle(s), { paddingLength: 4 }),
      plain(7, "hint", 0, 252, W, 36, specHint(), { textColor: 2, isEventCapture: 1 }),
    ];
  } else if (part === "span") {
    boxes = [
      plain(2, "modes", 40, 36, 496, 36, spanSelector(s, app.spanMode)),
      box(3, "mspan", 40, 80, 236, 110, spanBox(s, "middle", app.spanMode)),
      box(4, "rspan", 300, 80, 236, 110, spanBox(s, "ring", app.spanMode)),
      plain(5, "hint", 0, 252, W, 36, `Swipe: span type · ${specHint()}`, { textColor: 2, isEventCapture: 1 }),
    ];
  } else {
    const p = thumbPitch(s);
    boxes = [
      box(2, "fwd", 208, 32, 160, 64, p.forward, { paddingLength: 4 }),
      box(3, "left", 30, 127, 160, 64, p.left, { paddingLength: 4 }),
      box(4, "thumb", 208, 100, 160, 118, thumbHole(s), { borderRadius: 20, paddingLength: 4 }),
      box(5, "right", 386, 127, 160, 64, p.right, { paddingLength: 4 }),
      box(6, "rev", 208, 222, 160, 64, p.reverse, { paddingLength: 4 }),
      plain(7, "insert", 386, 32, 190, 90, thumbInsert(s)),
      plain(8, "hint", 0, 222, 200, 66, specHint().replace(" · ", "\n"), { textColor: 2, isEventCapture: 1 }),
    ];
  }
  return { containerTotalNum: boxes.length + 1, textObject: [head, ...boxes], menuObject: menu() };
}

function pickPage() {
  const items = app.bowlers.map((b) => pickLabel(b.name, b.phone, b.has_specs ? b.last_spec_at : null));
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, "WHICH BOWLER? · press to open · double: back", 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

// Changing a number: the list of numbers, the wheel, then old → new.

function specEditPage() {
  const s = app.spec!.snapshot;
  const items = app.editFields.map((f) => fieldRow(f, s));
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, `CHANGE A NUMBER · ${app.spec!.name} · double: back`, 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

// A line is about 27px: the wheel box holds its five lines, and the hint line
// that takes the swipes has nothing to scroll.
function specWheelPage() {
  const f = app.editField!;
  return {
    containerTotalNum: 4,
    textObject: [
      plain(1, "head", 0, 0, W, 30, `CHANGE · ${app.spec!.name} · ${f.label}`, { textColor: 3, paddingLength: 1 }),
      plain(2, "was", 40, 32, 496, 38, `Was  ${currentLabel(f, app.spec!.snapshot)}`),
      box(3, "wheel", 120, 72, 336, 162, wheelText(app.wheel, app.wheelAt), { paddingLength: 6 }),
      plain(4, "hint", 0, 252, W, 36, "Swipe: turn · Tap: review · Double: back", { textColor: 2, isEventCapture: 1 }),
    ],
    menuObject: menu(),
  };
}

function reviewContent(): string {
  const f = app.editField!;
  const before = currentLabel(f, app.spec!.snapshot);
  const after = app.wheel[app.wheelAt].label;
  const name = app.spec!.name;
  switch (app.editStep) {
    case "review": return reviewText(name, f, before, after);
    case "same": return `${name.toUpperCase()} · ${f.label}\n\nThe sheet already says ${before}.\n\nDouble: keep turning · Tap: back to the list`;
    case "saving": return `${name.toUpperCase()} · ${f.label}\n\nSaving ${after}…`;
    case "saved": return `${name.toUpperCase()} · ${f.label}\n\nSaved: ${app.editNote}\nThe old sheet is kept in ProshopSpeccy's history.\n\nTap: back to the list`;
    case "error": return `${name.toUpperCase()} · ${f.label}\n\nNot saved: ${app.editNote}\n\nTap: back to the list · Double: keep turning`;
  }
}

function specReviewPage() {
  return { containerTotalNum: 1, textObject: [text(1, "review", 0, H, fitPage(reviewContent()), 1)], menuObject: menu() };
}

async function refreshReview() {
  if (!app.bridge) return;
  if (app.page !== "specreview") return show("specreview");
  await app.bridge.textContainerUpgrade({ containerID: 1, containerName: "review", content: fitPage(reviewContent()) } as never);
}

async function openSpecEdit() {
  app.editFields = editFields(app.spec!.snapshot);
  return show("specedit");
}

async function onSpecEditGesture(g: Gesture, index: number) {
  if (!app.spec) return show(app.root);
  if (app.page === "specedit") {
    if (g === "double") { app.specPart = 0; return show("spec"); }
    const f = app.editFields[index];
    if (g !== "press" || !f) return;
    app.editField = f;
    app.wheel = wheelFor(f, app.spec.snapshot);
    app.wheelAt = wheelStart(f, app.wheel, app.spec.snapshot);
    return show("specwheel");
  }
  if (app.page === "specwheel") {
    if (g === "double") return show("specedit");
    if (g === "up" || g === "down") {
      const at = turn(app.wheelAt, g, app.wheel.length);
      if (at === app.wheelAt) return;
      app.wheelAt = at;
      return app.bridge?.textContainerUpgrade({ containerID: 3, containerName: "wheel", content: wheelText(app.wheel, at) } as never);
    }
    if (g !== "press") return;
    app.editStep = unchanged(app.editField!, app.spec.snapshot, app.wheel[app.wheelAt]) ? "same" : "review";
    return drawForPress(() => show("specreview"));   // "Press: save"
  }
  if (app.page === "specreview") {
    if (app.editStep === "saving") return;
    if (app.editStep === "review") {
      if (g === "press") return saveChange();
      if (g === "double") return show("specwheel");
      return;
    }
    if (g === "double" && (app.editStep === "same" || app.editStep === "error")) return show("specwheel");
    if (g === "press") return show("specedit");
  }
}

const SHEET_PAGES: Page[] = ["spec", "specedit", "specwheel", "specreview"];
const sheetOpen = () => !!app.spec && SHEET_PAGES.includes(app.back);

// A spoken change goes to the same Was / New screen as the wheel (or to the
// wheel, when no amount was said); when it's unclear, EDITH asks.
async function onSpokenChange(ch: ReturnType<typeof spokenChange> & object) {
  const said = app.heard;
  app.heard = "";
  if ("ask" in ch) {
    app.log.push(`You: ${said}`, `EDITH: ${ch.ask}`);
    app.changeAsked = said;
    app.done = true;
    app.step = "answer";
    if (app.handsFree) app.awaitUntil = Date.now() + ANSWER_WAIT_MS;
    return refreshVoice();
  }
  app.step = "answer";
  app.done = true;
  app.editFields = editFields(app.spec!.snapshot);
  app.editField = ch.field;
  app.wheel = wheelFor(ch.field, app.spec!.snapshot);
  if ("open" in ch) {
    app.wheelAt = wheelStart(ch.field, app.wheel, app.spec!.snapshot);
    return show("specwheel");
  }
  app.wheelAt = ch.index;
  app.editStep = unchanged(ch.field, app.spec!.snapshot, ch.value) ? "same" : "review";
  return drawForPress(() => show("specreview"));
}

// Saved only here, after the press on old → new. The sheet is read again
// first, so a change made at the shop since it was opened isn't overwritten.
async function saveChange() {
  const sheet = app.spec!, f = app.editField!, w = app.wheel[app.wheelAt];
  const before = currentLabel(f, sheet.snapshot);
  app.editStep = "saving";
  await refreshReview();
  try {
    const res = await saveSpecSheet(sheet, applyChange(sheet.snapshot, f, w), changeNote(f, before, w.label));
    app.editNote = `${f.label} is now ${w.label}.`;
    // Show what the database now holds.
    const fresh = app.specBowler ? await loadSpecSheet(app.specBowler).catch(() => null) : null;
    app.spec = fresh ?? { ...sheet, snapshot: applyChange(sheet.snapshot, f, w), lockVersion: res.lockVersion };
    app.editFields = editFields(app.spec.snapshot);
    app.editStep = "saved";
  } catch (err) {
    app.editNote = (err as Error).message;
    app.editStep = "error";
    // Someone else saved first: read their version so the next try starts from it.
    if (app.specBowler && (err as { status?: number }).status === 409) {
      const fresh = await loadSpecSheet(app.specBowler).catch(() => null);
      if (fresh) { app.spec = fresh; app.editFields = editFields(fresh.snapshot); app.editNote += ". Their version is loaded now; check it and try again"; }
    }
  }
  await refreshReview();
}

async function show(page: Page) {
  if (!app.bridge) return;
  // Redraws from the minute refresh don't count as activity; waking does.
  if (app.asleep) { app.asleep = false; armSleep(); }
  if (page !== "voice") { clearHomeTimer(); app.wantSpecName = false; }
  if (page === "hub" || page === "dash") app.root = page;
  // Details and EDITH go back to wherever they were opened from (Work Tickets'
  // own screens come back to its list).
  const over = (p: Page) => p === "voice" || p === "detail" || p === "notice" || p === "panel" || p === "glance";
  if (over(page) && !over(app.page)) app.back = app.page;
  if (page !== "notice") dropNotice();
  if (app.page === "glance") leaveGlance();
  app.page = page;
  app.layoutShown = "";
  app.staleTitle = "";
  if (page !== "voice" && page !== "textsend") motion.stop();
  app.dashTexts = [];
  if (page === "work") return work.redraw();
  if (page === "hub") {
    await app.bridge.rebuildPageContainer(hubPage() as never);
    app.hubSettled = true;
    return sendTiles(true);
  }
  const layout = page === "voice" ? voicePage() : page === "notice" && app.notice ? noticePage() : pageLayout(page);
  app.layoutShown = JSON.stringify(layout);
  await app.bridge.rebuildPageContainer(layout as never);
  if (page === "glance") await app.bridge.updateImageRawData({ containerID: 30, containerName: "gclock", imageData: clockBytes(clock()) } as never);
  syncImu();
}

// For the background refreshes: the board updates in place, and a list page is
// only rebuilt when what it shows changed, so the minute refresh doesn't make
// the screen flicker or throw the highlight back to the top of a list.
async function refresh(page: Page) {
  if (!app.bridge || app.asleep || app.page !== page) return;
  if (page === "board") return redrawBoard();
  const kept = keepShown();
  const layout = pageLayout(page);
  const fresh = keepShown();
  const json = JSON.stringify(layout);
  if (json === app.layoutShown) return;
  const d = diffLayout(app.layoutShown, layout);
  const bridge = app.bridge;
  if (d.kind === "same") return;
  if (d.kind === "texts") {
    app.layoutShown = json;
    await Promise.all(d.texts.map((t) => bridge.textContainerUpgrade(t as never)));
    return;
  }
  if (d.kind === "listChanged") {
    // New rows while Doug may be scrolling: the old ones stay (and stay
    // what a press opens); the title says there's more. Menu → Refresh shows them.
    restoreShown(kept);
    const shown = JSON.parse(app.layoutShown) as { textObject?: { containerID: number; containerName: string; content: string }[] };
    const title = shown.textObject?.find((t) => t.containerName === "title");
    if (title) {
      const hint = staleTitle(title.content, d.added);
      if (hint === app.staleTitle) return;
      app.staleTitle = hint;
      await bridge.textContainerUpgrade({ containerID: title.containerID, containerName: title.containerName, content: hint } as never);
      return;
    }
    restoreShown(fresh);   // no title to say it in: show the new rows after all
  }
  app.layoutShown = json;
  app.staleTitle = "";
  await bridge.rebuildPageContainer(layout as never);
}

// The rows each list page worked out last time it was drawn: a refresh that
// holds back new rows puts these back, so a press opens what's on screen.
function keepShown() {
  return { rows: app.rows, todoRows: app.todoRows, cards: app.cards, actions: app.actions, replyActs: app.replyActs,
    bowlers: app.bowlers, editFields: app.editFields, chatsShown: app.chatsShown, alertsShown: app.alertsShown, mailShown: app.mailShown };
}
function restoreShown(k: ReturnType<typeof keepShown>) { Object.assign(app, k); }

// Voice page updates in place: no flicker while the conversation moves on.
// refreshVoice() brings the pop-up up if it isn't; paintVoice() only redraws
// it when it's already on screen (for motion frames, countdown ticks and
// late answers, which must never pull Doug back to EDITH).
async function refreshVoice() {
  if (!app.bridge) return;
  syncMotion();
  if (app.page !== "voice") return show("voice");
  voiceShown = voiceText();
  await app.bridge.textContainerUpgrade({ containerID: POP.id, containerName: POP.name, content: voiceShown } as never);
}

let voiceShown = "";   // the pop-up's words as last sent: a frame that changes nothing sends nothing
async function paintVoice() {
  if (!app.bridge || app.page !== "voice" || app.asleep) return;
  const content = voiceText();
  if (content === voiceShown) return;
  voiceShown = content;
  await app.bridge.textContainerUpgrade({ containerID: POP.id, containerName: POP.name, content } as never);
}

// The one timer behind the moving bits; any page or step change re-decides it.
const motion = new Ticker();
function syncMotion() {
  const sendListening = app.page === "textsend" && app.sendStep === "listening";
  const mode = sendListening ? "send-listen"
    : app.page !== "voice" || app.asleep ? ""
    : app.step === "listening" ? "listen"
    : app.step === "hearing" || app.step === "thinking" ? `think-${app.step}`
    : app.step === "confirm" && app.countdown > 0 ? "countdown" : "";
  if (!mode) { motion.stop(); return; }
  // 4 frames a second at most for the level bar and the countdown, 2.5 for the dots.
  const every = mode.startsWith("think") ? 400 : 250;
  motion.start(mode, every, () => {
    if (mode === "send-listen") { if (app.page === "textsend") refreshSendFrame(); else motion.stop(); return; }
    if (app.page !== "voice") { motion.stop(); return; }
    paintVoice().catch(() => {});
  });
}

// The dashboard updates in place every minute: the clock and both boxes.
async function refreshDash() {
  if (!app.bridge || app.page !== "dash" || app.asleep) return;
  const today = shopToday();
  const up = (id: number, name: string, content: string) => {
    if (app.dashTexts[id] === content) return;
    app.dashTexts[id] = content;
    return app.bridge!.textContainerUpgrade({ containerID: id, containerName: name, content } as never);
  };
  await Promise.all([up(1, "head", headLine()), up(2, "appts", dashAppointments(app.appts, app.place, today)),
    up(3, "tickets", dashTickets(app.tickets, app.place, today))]);
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

async function loadData(redraw = true) {
  const today = shopToday();
  try {
    [app.appts, app.tickets] = await Promise.all([loadAppointments(today, 14), loadTickets()]);
    app.updated = `Updated ${clock()}`;
    app.lastDataAt = Date.now();
    feedDone("Shop", true);
    postApptNotices();
  } catch (err) {
    app.updated = `Couldn't load: ${(err as Error).message}`;
    feedDone("Shop", false);
    console.warn(app.updated);
  }
  await loadTodoData(false);
  if (!redraw || app.asleep) return;   // a blank screen stays blank; the data is ready for waking
  if (app.page === "hub") await redrawHub();
  else if (app.page === "dash") await redrawDash();
  else if (app.page === "appts" || app.page === "tickets" || app.page === "todos" || app.page === "board" || app.page === "alerts") await refresh(app.page);
}

// To-dos and the board come from the Mac at home; if it's off, the shop screens still work.
async function loadTodoData(redraw = true) {
  if (!hasEdith()) { app.todos = null; app.board = null; return; }
  await Promise.all([
    loadTodos(edith()).then((t) => { app.todos = t; app.todoError = ""; feedDone("To-do", true); }, (err) => {
      app.todoError = (err as Error).message;
      feedDone("To-do", false);
      console.warn("To-dos:", app.todoError);
    }),
    loadBoard(edith()).then((b) => { app.board = b; app.boardError = ""; }, (err) => {
      app.boardError = (err as Error).message;
      console.warn("Board:", app.boardError);
    }),
  ]);
  if (redraw && app.asleep) return;
  if (redraw && (app.page === "todos" || app.page === "board")) await refresh(app.page);
  if (redraw && app.page === "dash") await redrawDash();
  if (redraw && app.page === "hub") await redrawHub();
}

async function redrawDash() {
  return refreshDash();
}

// The To-do app opens on the board, with the box on Doing (or To Do when Doing is empty).
async function openTodos() {
  app.focus = firstFocus(app.board);
  app.said = "";
  await show("board");
  const had = !!app.board;
  await loadTodoData();
  if (!had && app.board && app.page === "board") { app.focus = firstFocus(app.board); await redrawBoard(); }
}

// A card pressed on the card page: move it, or tick one of its tasks off.
async function cardAction(a: CardAction | undefined) {
  const c = app.card;
  if (!c || !a) return;
  try {
    if (a.move) {
      const to: Status = a.move;
      await moveCard(edith(), c.id, to);
      if (app.board) app.board = withMove(app.board, c.id, to);
      app.said = movedLine(c, to);
      app.focus = focusOfStatus(to);
      app.card = null;
      await show("board");
      if (!isDemo()) await loadTodoData();
      return;
    }
    if (a.task) {
      const t = a.task;
      await setTodoDone(edith(), t.id, !t.done);
      const tasks = c.tasks.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x));
      app.card = { ...c, tasks };
      if (app.board) app.board = { ...app.board, projects: app.board.projects.map((p) => (p.id === c.id ? app.card! : p)) };
      await show("card");
      holdPresses(600);
      if (!isDemo()) loadTodoData(false);
    }
  } catch (err) {
    app.card = { ...c, notes: `Couldn't save: ${(err as Error).message}` };
    return show("card");
  }
}

// Press on an open to-do: tick it off (or, for one done today, put it back).
async function toggleTodo() {
  const t = app.todo;
  if (!t) return show(app.todoFrom);
  try {
    await setTodoDone(edith(), t.id, !t.done);
    if (isDemo() && app.todos) app.todos = app.todos.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x));
    else await loadTodoData(false);
  } catch (err) {
    app.todoError = (err as Error).message;
    app.todo = { ...t, title: `${t.title}\n\nCouldn't save: ${app.todoError}` };
    return show("todo");
  }
  app.todo = null;
  return show(app.todoFrom);
}


// ---------------------------------------------------------------------------
// Texts
// ---------------------------------------------------------------------------

function textsPage() {
  const { shown, rows: labels } = capRows(app.chats ?? [], (c) => chatLabel(c));
  app.chatsShown = shown;
  // Seen in the list: they won't pop up as well.
  if (app.notices.markKeys(app.chatsShown.filter((c) => c.unread && !c.last.me).map((c) => `t:${c.id}:${c.last.at}`))) saveShown();
  const rows = !hasEdith() ? ["Set the glasses code on your phone"]
    : app.chats ? (app.chats.length ? labels : ["No texts in the last 30 days"])
    : [app.chatsError ? `Couldn't load: ${app.chatsError}` : "Loading…"];
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, chatsTitle(app.chats), 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: rows.length, itemName: rows.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

// The conversation on top, newest at the bottom; the replies to scroll through below.
function chatPage() {
  const c = app.convo!;
  app.replyActs = replyActions(c, app.replies, app.repliesError);
  const items = app.replyActs.map((a) => a.label);
  return {
    containerTotalNum: 2,
    textObject: [box(1, "convo", 0, 0, W, 156, `${c.name}${c.stale ? " (Mac behind)" : ""}\n${convoText(c, 230)}`, { paddingLength: 5 })],
    listObject: [{
      xPosition: 0, yPosition: 160, width: W, height: H - 160,
      containerID: 2, containerName: "replies", isEventCapture: 1,
      itemContainer: { itemCount: items.length, itemName: items.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

const sendContent = () => fitPage(sendText(app.sendStep, app.draft.name || app.convo?.name || "", app.draft.text, app.sendNote, app.holdToTalk)
  + (app.sendStep === "listening" ? `  ${levelBar(app.levels)}\nDouble: cancel` : ""));

let sendShown = "";
function refreshSendFrame() {
  if (!app.bridge || app.page !== "textsend" || app.asleep) return;
  const content = sendContent();
  if (content === sendShown) return;
  sendShown = content;
  app.bridge.textContainerUpgrade({ containerID: 7, containerName: "send", content } as never).catch(() => {});
}

function textSendPage() {
  sendShown = sendContent();
  return { containerTotalNum: 1, textObject: [text(7, "send", 0, H, sendShown, 1)], menuObject: menu() };
}

async function refreshSend(step?: SendStep) {
  if (step) app.sendStep = step;
  if (!app.bridge) return;
  if (app.page !== "textsend") { await show("textsend"); return syncMotion(); }
  syncMotion();
  sendShown = sendContent();
  await app.bridge.textContainerUpgrade({ containerID: 7, containerName: "send", content: sendShown } as never);
}

async function loadChatsData(redraw = true) {
  if (!hasEdith()) { app.chats = null; return; }
  try {
    app.chats = applySeen(await loadChats(edith()), app.seen);
    app.chatsError = "";
    feedDone("Texts", true);
    if (!app.textsSince) app.textsSince = newestAt(app.chats);
  } catch (err) {
    app.chatsError = (err as Error).message;
    feedDone("Texts", false);
    console.warn("Texts:", app.chatsError);
  }
  if (redraw && !app.asleep && (app.page === "texts" || app.page === "alerts")) await refresh(app.page);
}

async function openTexts() {
  await show("texts");
  await loadChatsData();
}

// The conversation page is drawn once, when the whole conversation and
// EDITH's ideas are both in (or after 1.5 s, whichever is first), so its rows
// don't move under Doug's finger. Until then the page he was on stays up and
// presses wait.
const CHAT_WAIT_MS = 1500;
async function openChat(c: Chat, from: Page = app.page === "chat" || app.page === "textsend" ? app.chatFrom : app.page) {
  const gen = ++app.convoGen;
  app.chatFrom = from === "notice" ? app.back : from;
  markSeen(c, c.last.at).catch((err) => console.warn("Seen:", err));
  app.convo = { id: c.id, name: c.name, group: c.group, canReply: c.canReply, texts: [c.last] };
  app.replies = c.canReply ? null : [];
  app.repliesError = "";
  const startPage = app.page;
  holdPresses(CHAT_WAIT_MS + 300);
  const full = loadChat(edith(), c.id).then((convo) => { if (gen === app.convoGen) app.convo = convo; },
    (err) => console.warn("Conversation:", (err as Error).message));
  const both = Promise.all([full, c.canReply ? ideas(gen, false) : null]);
  await Promise.race([both, new Promise((r) => setTimeout(r, CHAT_WAIT_MS))]);
  if (gen !== app.convoGen || app.page !== startPage) { app.pressAfter = 0; return; }
  await show("chat");
  app.pressAfter = 0;
  const drawn = () => JSON.stringify([app.convo?.texts.length, app.replies, app.repliesError]);
  const was = drawn();
  await both;
  if (gen === app.convoGen && app.page === "chat" && !app.asleep && drawn() !== was) await show("chat");
}

async function ideas(gen = app.convoGen, redraw = true) {
  const c = app.convo;
  if (!c) return;
  try {
    const r = await suggestReplies(edith(), c.id);
    if (gen !== app.convoGen) return;
    app.replies = r;
    app.repliesError = "";
  } catch (err) {
    if (gen !== app.convoGen) return;
    app.replies = [];
    app.repliesError = (err as Error).message;
  }
  if (redraw && app.page === "chat" && !app.asleep) await show("chat");
}

// Picked or said: get it ready on the Mac (nothing is sent), then wait for the press.
async function readyReply(words: string) {
  const c = app.convo;
  if (!c) return show("texts");
  app.draft = { token: "", name: c.name, text: words.replace(/\s+/g, " ").trim() };
  app.sendNote = "";
  await refreshSend("drafting");
  try {
    const d = await draftReply(edith(), c.id, app.draft.text);
    app.draft = { token: d.token, name: d.name, text: d.text };
    await drawForPress(() => refreshSend("ready"));   // "Press: send": a press already on its way doesn't count
  } catch (err) {
    app.sendNote = (err as Error).message;
    await refreshSend("error");
  }
}

async function sendDraft() {
  if (!app.draft.token) return;
  const token = app.draft.token;
  app.draft = { ...app.draft, token: "" };   // one press, one text
  await refreshSend("sending");
  try {
    await sendReply(edith(), token);
  } catch (err) {
    app.sendNote = (err as Error).message;
    return refreshSend("error");
  }
  await refreshSend("sent");
  const gen = app.convoGen;
  setTimeout(() => {
    if (app.page !== "textsend" || app.sendStep !== "sent" || gen !== app.convoGen || !app.convo) return;
    const c = app.convo;
    // Back to the conversation, with the reply in it; fresh ideas for what comes next.
    app.convo = { ...c, texts: [...c.texts, { me: true, from: "Me", text: app.draft.text, at: new Date().toISOString() }] };
    app.replies = null;
    show("chat").then(() => Promise.all([
      // (Demo mode sends nothing, so its made-up conversation wouldn't have the reply.)
      isDemo() ? null : loadChat(edith(), c.id).then((cv) => { if (gen === app.convoGen) app.convo = cv; }).catch(() => {}),
      loadChatsData(false),
    ])).then(() => ideas(gen)).catch((err) => console.warn("Texts:", err));
  }, isDemo() ? 1500 : 2500);
}

// Doug's own words: the same hold (or press) to talk, but they become the reply.
async function startDictation(holdToTalk: boolean) {
  if (!app.bridge || app.recording || !app.convo?.canReply) return;
  app.dictating = true;
  app.recording = true;
  app.holdToTalk = holdToTalk;
  app.chunks = [];
  app.bytes = 0;
  app.levels = [];
  syncImu();
  app.draft = { token: "", name: app.convo.name, text: "" };
  // The mic opens with the draw, not after it: a quick release must find it open to close it.
  const mic = app.handsFree ? Promise.resolve(true) : app.bridge.audioControl(true, AudioInputSource.Glasses);
  await Promise.all([mic, refreshSend("listening")]);
}

async function stopDictation() {
  app.recording = false;
  app.dictating = false;
  if (!app.handsFree) await app.bridge?.audioControl(false);
  app.catcher.reset();
  if (app.bytes < 8000 && !isDemo()) return show("chat");   // a slip, not speech
  await refreshSend("hearing");
  try {
    const out = isDemo() ? { heard: "Sounds good, see you at 6" } : await transcribe(edith(), toBase64(app.chunks));
    const w = wakeSplit(out.heard || "");
    const words = (w.woke ? w.rest : out.heard || "").trim();
    app.chunks = [];
    if (!words) { app.sendNote = "I didn't catch that."; return refreshSend("error"); }
    return readyReply(words);
  } catch (err) {
    app.chunks = [];
    app.sendNote = `Couldn't reach EDITH: ${(err as Error).message}`;
    return refreshSend("error");
  }
}

async function onChatAction(a: ReplyAction | undefined) {
  if (!a || !app.convo) return;
  if (a.reply) return readyReply(a.reply);
  if (a.say) return startDictation(false);
  if (a.more) { app.replies = null; await show("chat"); return ideas(); }
  if (a.all) { app.detail = convoAll(app.convo); return show("detail"); }
  if (a.settle) return settle(app.convo);
}

// ---------------------------------------------------------------------------
// Alerts, Email and the new-text pop-up
// ---------------------------------------------------------------------------

function listOf(title: string, rows: string[]) {
  return {
    containerTotalNum: 2,
    textObject: [text(1, "title", 0, 32, title, 0, { textColor: 3 })],
    listObject: [{
      xPosition: 0, yPosition: 32, width: W, height: H - 32,
      containerID: 2, containerName: "list", isEventCapture: 1,
      itemContainer: { itemCount: rows.length, itemName: rows.map(fitItem), isItemSelectBorderEn: 1 },
    }],
    menuObject: menu(),
  };
}

function alertsPage() {
  const all = currentAlerts();
  const { shown: list, rows: labels } = capRows(all, (a) => a.label);
  app.alertsShown = list;
  if (app.notices.markKeys(list.map((a) => a.key))) saveShown();
  const rows = list.length ? labels
    : [!hasEdith() ? "Set the glasses code on your phone" : app.chatsError ? `Couldn't load texts: ${app.chatsError}` : "All clear. Nothing needs you right now."];
  return listOf(alertsTitle(all), rows);
}

function mailPage() {
  const m = app.mail;
  const { shown, rows: labels } = capRows(m?.items ?? [], mailLabel);
  app.mailShown = shown;
  const rows = !hasEdith() ? ["Set the glasses code on your phone"]
    : !m ? [app.mailError ? `Couldn't load: ${app.mailError}` : "Loading…"]
    : !m.accounts ? ["No email account on the Mac yet", "Ask Claude to add your Gmail"]
    : m.items.length ? labels : ["Nothing worth a look in 2 days"];
  const urgent = m ? m.items.filter((i) => i.urgent).length : 0;
  return listOf(`EMAIL${urgent ? ` · ${urgent} urgent` : ""} · read-only · double: back`, rows);
}

async function openAlerts() {
  await show("alerts");
  await Promise.all([loadChatsData(false), loadMailData(false)]);
  await refresh("alerts");
}

async function openMail() {
  await show("mail");
  await loadMailData();
}

async function loadMailData(redraw = true) {
  if (!hasEdith()) { app.mail = null; return; }
  try {
    app.mail = await loadMail(edith());
    app.mailError = "";
    feedDone("Email", true);
    postMailNotices();
  } catch (err) {
    app.mailError = (err as Error).message;
    feedDone("Email", false);
    console.warn("Email:", app.mailError);
  }
  if (redraw && !app.asleep && (app.page === "mail" || app.page === "alerts")) await refresh(app.page);
  if (redraw && app.page === "hub") await redrawHub();
}

/** A press on an alert: straight to the thing itself. */
async function openAlert(a: Alert) {
  if (a.chatId) {
    const c = app.chats?.find((x) => x.id === a.chatId);
    return c ? openChat(c, "alerts") : openAlerts();
  }
  if (a.mail) { app.detail = mailDetail(a.mail); return show("detail"); }
  if (a.reminder) { places.done(a.reminder.id); app.detail = reminderDetail(a.reminder); return show("detail"); }
  if (a.detail) { app.detail = a.detail; return show("detail"); }
  if (a.todo) {
    const rows = todoRows(app.todos || [], shopToday());
    app.todoRows = rows;
    app.todo = a.todo;
    app.todoFrom = "alerts";
    await show("todo");
    return holdPresses(600);   // a press ticks it off: not one meant for the list
  }
}

async function saveSeen() {
  app.seen = trimSeen(app.seen);
  await app.bridge?.setLocalStorage("seen", JSON.stringify(app.seen));
}

/** Opened on the glasses: it stops counting as new (Messages on the Mac still says unread). */
async function markSeen(c: { id: string }, at: string) {
  if ((app.seen.texts[c.id] || "") >= at) return;
  app.seen.texts[c.id] = at;
  if (app.chats) app.chats = applySeen(app.chats, app.seen);
  await saveSeen();
}

/** "No reply needed": the waiting text leaves Alerts until they write again. */
async function settle(c: Conversation) {
  const last = c.texts.at(-1);
  const chat = app.chats?.find((x) => x.id === c.id);
  app.seen.settled[c.id] = chat?.waitingSince || last?.at || new Date().toISOString();
  await saveSeen();
  app.convoGen++;
  app.convo = null;
  await show(app.chatFrom === "alerts" ? "alerts" : "texts");
}

/** The pop-up is gone from the screen, however that happened. */
function dropNotice() {
  clearNotice();
  app.notice = null;
  app.noticeGen++;
  app.noticeWoke = false;
}

function clearNotice() {
  if (app.noticeTimer) clearTimeout(app.noticeTimer);
  app.noticeTimer = 0;
}

// A place reminder that went off. It stays unseen on the Mac (and in Alerts)
// until Doug presses it: "later" and no answer both leave it there.
function popPlace(item: ReminderItem): boolean {
  const { who, body, long } = reminderWords(item);
  postNotice({ key: `r:${item.id}`, kind: "place", who, body, press: long ? "read" : "done", at: Date.parse(item.at) || Date.now(),
    level: app.popups ? "now" : "quiet", data: item });
  return true;
}

// Not over a recording, a send, a number being changed, or EDITH answering.
const NO_POPUP: Page[] = ["voice", "textsend", "specedit", "specwheel", "specreview", "notice"];
const screenFree = () => !busyNow() && !NO_POPUP.includes(app.page) && !(app.page === "work" && work.busy());
const noticeCtx = () => ({ now: Date.now(), free: screenFree(), screenOn: !app.asleep, quietUntil: app.quietUntil });

/**
 * The ONE way anything pops up: texts, urgent email, appointments, EDITH's
 * late answers, and whatever the location and ticket work adds. Everything
 * still shows in Alerts and the badges; this only decides about the pop-up.
 */
function postNotice(n: Notice) {
  if (app.notices.post(n)) kickNotices();
}

/** Shows the next waiting notice, if the screen is free for it. */
function kickNotices() {
  if (app.notice || app.page === "notice") return;
  const next = app.notices.next(noticeCtx());
  if (next) showNotice(next.notice, next.index, next.total).catch((err) => console.warn("Pop-up:", err));
}

let saveShownTimer: ReturnType<typeof setTimeout> | 0 = 0;
function saveShown() {
  if (saveShownTimer) return;
  saveShownTimer = setTimeout(() => {
    saveShownTimer = 0;
    app.bridge?.setLocalStorage("noticeShown", JSON.stringify(app.notices.shownKeys())).catch(() => {});
  }, 1000);
}

async function showNotice(n: Notice, index = 1, total = 1) {
  if (n.kind === "text" && app.page === "chat" && app.convo?.id === n.chatId) {   // already reading that conversation: just bring it up to date
    app.notices.markShown(n);
    saveShown();
    const cv = await loadChat(edith(), n.chatId!).catch(() => null);
    const c = app.chats?.find((x) => x.id === n.chatId);
    if (cv && app.page === "chat" && app.convo?.id === n.chatId) { app.convo = cv; if (c) await markSeen(c, c.last.at); await show("chat"); }
    return;
  }
  app.notices.markShown(n);
  saveShown();
  app.notice = n;
  app.noticeOf = [index, total];
  if (app.page !== "notice") {
    // "Later" goes back to exactly this page (the glance goes back to blank).
    const glance = app.page === "glance";
    app.noticeWoke = app.asleep || glance;
    app.noticeBack = glance ? app.glanceFrom : app.page;
    if (glance) app.back = app.glanceFrom;
  }
  const gen = ++app.noticeGen;
  await show("notice");
  holdPresses();   // a press already on its way was meant for the page underneath
  app.doubleAfter = app.pressAfter;
  armSleep();
  clearNotice();
  app.noticeTimer = setTimeout(() => { dismissNotice().catch((err) => console.warn("Pop-up:", err)); }, NOTICE_SHOW_MS);
  // The eye-catcher: on, off, on (500 ms apart), then it stays.
  const blink = async (on: boolean) => {
    if (gen !== app.noticeGen || app.page !== "notice" || !app.bridge) return;
    await app.bridge.updateImageRawData({ containerID: NOTE.icon, containerName: "nicon", imageData: noticeIconBytes(n.kind, on) } as never);
  };
  await blink(true);
  setTimeout(() => { blink(false).then(() => new Promise((r) => setTimeout(r, 500))).then(() => blink(true)).catch(() => {}); }, 500);
}

async function dismissNotice() {
  clearNotice();
  if (app.page !== "notice") return;
  app.notice = null;
  app.noticeGen++;
  const woke = app.noticeWoke;
  app.noticeWoke = false;
  // More waiting: the next one gets its turn.
  const next = app.notices.next({ ...noticeCtx(), free: true, screenOn: !woke });
  if (next) { app.noticeWoke = woke; return showNotice(next.notice, next.index, next.total); }
  if (woke) {
    app.page = app.noticeBack;
    await goToSleep(true);
    // Something keeps the screen awake (a countdown, a recording): show where he was.
    if (!app.asleep) return show(app.noticeBack);
    return;
  }
  return show(app.noticeBack);
}

/** A press on the pop-up: straight to the thing itself. */
async function openNotice(n: Notice) {
  if (n.kind === "place") {
    const r = n.data as ReminderItem;
    places.done(r.id).catch((err) => console.warn("Place reminders:", err));
    if (!isLong(r)) return dismissNotice();
  }
  if (n.kind === "ticket" && typeof n.data === "number") {
    dropNotice();
    app.page = "work";
    return work.openTicket(n.data);
  }
  dropNotice();
  if (n.kind === "text") {
    const c = app.chats?.find((x) => x.id === n.chatId);
    return c ? openChat(c, "notice") : openTexts();
  }
  if (n.kind === "edith") {
    const d = n.data as { asked: string; said: string; open?: () => Promise<unknown> } | undefined;
    if (d?.open) return d.open();
    if (d && !app.log.includes(`EDITH: ${d.said}`)) { app.log = [`You: ${d.asked}`, `EDITH: ${d.said}`]; }
    if (app.step === "thinking" || app.step === "hearing") { /* a newer question is still on its way */ } else app.step = "answer";
    app.done = true;
    return show("voice");
  }
  if (n.kind === "mail" && n.data) { app.detail = mailDetail(n.data as MailItemLike); return show("detail"); }
  if (n.kind === "place") { app.detail = reminderDetail(n.data as ReminderItem); return show("detail"); }
  app.detail = typeof n.data === "string" ? n.data : `${n.who}\n\n${n.body}`;
  return show("detail");
}
type MailItemLike = Parameters<typeof mailDetail>[0];

/** Holding on a text pop-up: say a reply to that person (sending still needs its own press). */
async function replyToNotice(n: Notice) {
  const c = app.chats?.find((x) => x.id === n.chatId);
  if (!c?.canReply) return;
  dropNotice();
  const gen = ++app.convoGen;
  app.chatFrom = app.back;
  markSeen(c, c.last.at).catch(() => {});
  app.convo = { id: c.id, name: c.name, group: c.group, canReply: c.canReply, texts: [c.last] };
  app.replies = null;
  loadChat(edith(), c.id).then((cv) => { if (gen === app.convoGen) app.convo = cv; }).catch(() => {})
    .then(() => (gen === app.convoGen ? ideas(gen) : undefined)).catch(() => {});
  return startDictation(true);
}

// Every 15 seconds (30 while the lenses are blank): anything new? Also keeps
// Alerts and the hub's badges fresh.
async function pollTexts() {
  if (!hasEdith()) return;
  const before = app.textsSince;
  await loadChatsData(false);
  if (!app.chats) return;
  app.textsSince = newestAt(app.chats) || before;
  if (before) {
    // Every new text is posted; only ones from a person, with pop-ups on, may pop up.
    for (const c of newArrivals(app.chats, before, app.seen).reverse()) {
      postNotice({ key: `t:${c.id}:${c.last.at}`, kind: "text", who: c.name, body: `"${c.last.text}"`, at: new Date(c.last.at).getTime(),
        level: app.popups && fromPerson(c) ? "now" : "quiet", chatId: c.id });
    }
  }
  if (app.asleep || app.page === "notice") return;
  if (app.page === "hub") await redrawHub();
  else if (app.page === "texts" || app.page === "alerts") await refresh(app.page);
}

// A ticket that's new on Doug's list since the last look: a "soon" notice, on the glasses only.
let ticketsKnown: Set<number> | null = null;
function postTicketNotices() {
  const mine = work.mine();
  if (!mine) return;
  const known = ticketsKnown;
  ticketsKnown = new Set([...(known ?? []), ...mine.map((t) => t.id)]);
  if (!known || app.page === "work") return;   // the first look, or he's looking at the list
  for (const t of mine) {
    if (!known.has(t.id)) postNotice({ key: `w:${t.id}`, kind: "ticket", who: `#${t.id}`, body: rowLabel(t).replace(/^\d+ /, ""), at: Date.now(), level: "soon", data: t.id });
  }
}

// Urgent email that's new since the last look: a "soon" notice.
function postMailNotices() {
  if (!app.mail) return;
  const urgent = app.mail.items.filter((m) => m.urgent);
  if (!app.mailKnown) { app.mailKnown = new Set(urgent.map((m) => m.n)); return; }
  for (const m of urgent) {
    if (app.mailKnown.has(m.n)) continue;
    app.mailKnown.add(m.n);
    postNotice({ key: `m:${m.n}`, kind: "mail", who: m.from, body: m.summary || m.subject, at: new Date(m.at).getTime() || Date.now(), level: "soon", data: m });
  }
}

// An appointment today, in this house, starting within 15 minutes: a "now" notice.
function postApptNotices() {
  const now = shopNowTime(), soon = shopNowTime(new Date(Date.now() + 15 * 60000));
  for (const a of app.appts) {
    if (a.appt_date !== shopToday() || a.completed || !a.appt_time || !(a.location === app.place || app.place === "Both")) continue;
    if (a.appt_time < now || a.appt_time > soon || app.apptNoticed.has(a.id)) continue;
    app.apptNoticed.add(a.id);
    const at = new Date(`${a.appt_date}T${a.appt_time}`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    postNotice({ key: `a15:${a.id}:${a.appt_date}`, kind: "appt", who: `${a.customer_name} at ${at}`, body: a.service, at: Date.now(), level: "now",
      data: `${a.customer_name} · ${at}\n${a.service}${a.notes ? `\n\n${a.notes}` : ""}` });
  }
}

// ---------------------------------------------------------------------------
// Sleep: the SDK can't switch the display off, but a page with nothing on
// it lights no pixels, which looks (and saves power) the same.
// ---------------------------------------------------------------------------

// Mid-conversation or mid-recording never counts as idle.
const busyNow = () => app.recording || app.busy || app.countdown > 0 || (app.page === "work" && work.busy())
  || (app.page === "voice" && ["listening", "hearing", "confirm", "thinking", "waiting"].includes(app.step))
  || (app.page === "textsend" && ["listening", "hearing", "drafting", "sending"].includes(app.sendStep));

// Scrolling inside a list isn't reported to the app, so a list page waits at
// least 5 minutes before it blanks (or longer, if that's the setting).
const LIST_PAGES: Page[] = ["dash", "appts", "tickets", "todos", "column", "card", "texts", "chat", "alerts", "mail", "pick", "specedit", "panel"];
const sleepMs = () => (!app.sleepAfter ? 0
  : 1000 * (LIST_PAGES.includes(app.page) || (app.page === "work" && work.atList()) ? Math.max(app.sleepAfter, 300) : app.sleepAfter));

function armSleep() {
  app.lastTouch = Date.now();
  if (app.sleepTimer) clearTimeout(app.sleepTimer);
  app.sleepTimer = 0;
  if (!app.sleepAfter) return;
  app.sleepTimer = setTimeout(() => { goToSleep().catch((err) => console.warn("Sleep:", err)); }, app.sleepAfter * 1000);
}

/** Blanks the lenses. `force`: now, however recently he touched something (Blank the screen, a pop-up that lit them). */
async function goToSleep(force = false) {
  if (!app.bridge || app.asleep) return;
  if (busyNow()) return armSleep();
  // A list page waits longer: come back when its time is up.
  const left = app.lastTouch + sleepMs() - Date.now();
  if (!force && left > 50) {
    if (app.sleepTimer) clearTimeout(app.sleepTimer);
    app.sleepTimer = setTimeout(() => { goToSleep().catch((err) => console.warn("Sleep:", err)); }, left);
    return;
  }
  clearHomeTimer();
  // EDITH's answer or a detail card isn't worth coming back to; the lists and sheets are.
  if (app.page === "notice") { dropNotice(); app.page = app.noticeBack; }
  if (app.page === "glance") { leaveGlance(); app.page = app.glanceFrom; }
  if (app.page === "panel") app.page = "hub";
  if (app.page === "voice" || app.page === "detail" || app.page === "todo" || app.page === "card" || app.page === "textsend") {
    app.page = app.page === "todo" ? "todos" : app.page === "card" ? "column" : app.page === "textsend" ? "chat" : app.root;
  }
  if (app.page === "work") work.settle();
  app.asleep = true;
  syncImu();
  await app.bridge.rebuildPageContainer({
    containerTotalNum: 1,
    textObject: [text(9, "sleep", 0, H, " ", 1)],
    menuObject: menu(),
  } as never);
}

// "Hey Even, show my to-dos": EDITH can't open this app, but while it's open
// it asks the Mac every few seconds whether EDITH wants a screen up.
async function checkWish() {
  if (!hasEdith() || app.recording || app.busy || app.countdown > 0 || app.page === "textsend") return;
  if (app.page === "voice" && ["listening", "hearing", "confirm", "thinking", "waiting"].includes(app.step)) return;
  let wish;
  try { wish = newWish(await screenWish(edith()), app.lastWish); } catch { return; }
  if (!wish) return;
  app.lastWish = wish.id!;
  armSleep();
  if (wish.screen === "todos") return openTodos();
  if (wish.screen === "hub") return show("hub");
  if (wish.screen === "work") return openWork();
  if (wish.screen === "spec" && wish.arg) {
    await show("voice");
    newConversationIfDone();
    app.heard = `Show ${wish.arg}'s spec sheet`;
    return openSpec(wish.arg);
  }
  if (wish.screen === "appts" || wish.screen === "tickets" || wish.screen === "dash") return show(wish.screen);
}

// ---------------------------------------------------------------------------
// Voice: hold to talk
// ---------------------------------------------------------------------------

function newConversationIfDone() {
  if (app.done) { app.log = []; }
}

async function startRecording(holdToTalk: boolean) {
  if (!app.bridge || app.recording) return;
  stopCountdown();
  clearHomeTimer();
  if (!hasEdith()) {
    app.step = "error";
    app.log = ["Set the glasses code on your phone first."];
    return refreshVoice();
  }
  newConversationIfDone();
  voice.stop();             // a new question cuts the last answer short
  app.turnId = newTurnId();
  turnClock.begin(app.turnId);
  app.recording = true;
  app.holdToTalk = holdToTalk;
  app.heard = "";
  app.chunks = [];
  app.bytes = 0;
  app.levels = [];
  app.step = "listening";
  syncImu();
  // The mic opens first, without waiting for the screen, so the first words aren't lost.
  // In hands-free the mic is already open; the same stream is used.
  const mic = app.handsFree ? Promise.resolve(true) : app.bridge.audioControl(true, AudioInputSource.Glasses);
  await Promise.all([mic, refreshVoice()]);
}

// When the words go: at once for a question that changes nothing, otherwise
// after a press (hold-to-talk) or a countdown (hands-free), as before.
function planFor(words: string, handsFree: boolean): Plan {
  const later: Plan = handsFree ? COUNTDOWN : "press";
  // A spoken change to an open sheet keeps its confirm step.
  if (sheetOpen() && !app.wantSpecName
    && (app.changeAsked || spokenChange(words, app.spec!.snapshot, currentPart(), app.spanMode))) return later;
  // Showing a spec sheet changes nothing.
  if (app.wantSpecName || specRequest(words) !== null) return "now";
  return sendPlan(words, { answering: !app.done, handsFree });
}

async function stopRecording() {
  if (!app.bridge || !app.recording) return;
  if (app.dictating) return stopDictation();
  const turnId = app.turnId;
  // This recording's audio is taken now: audio that arrives after the release isn't part of it.
  const chunks = app.chunks;
  const bytes = app.bytes;
  app.chunks = [];
  app.bytes = 0;
  app.recording = false;
  turnClock.mark(turnId, "release");
  const micOff = app.handsFree ? Promise.resolve(true) : app.bridge.audioControl(false);
  micOff.catch((err: unknown) => console.warn("Mic off:", err));
  app.catcher.reset();
  if (bytes < 8000 && !isDemo()) {   // under a quarter second: a slip, not speech
    app.step = "answer";
    return app.log.length ? refreshVoice() : show(app.back);
  }
  app.step = "hearing";
  // The mic closing, the "Hearing that…" box and the words all start together; only the words are waited for.
  refreshVoice().catch((err) => console.warn("Voice box:", err));
  let words = "";
  let failed = "";
  try {
    words = (await transcribe(edith(), toBase64(chunks), { turn: turnId })).heard || "";
  } catch (err) {
    failed = (err as Error).message;
  }
  if (turnId !== app.turnId) return;   // Doug is already saying something else
  if (app.page !== "voice") { app.step = "answer"; return; }   // he went back meanwhile: nothing is sent
  turnClock.mark(turnId, "heard");
  if (failed) {
    app.step = "error";
    app.log.push(`Couldn't reach EDITH: ${failed}`);
    return refreshVoice();
  }
  // People say the name while holding too; it isn't part of the request.
  const w = wakeSplit(words);
  app.heard = w.woke ? w.rest : words;
  if (!app.heard) {
    app.step = "error";
    app.log.push("I didn't catch that.");
    return refreshVoice();
  }
  if (planFor(app.heard, false) === "now") return sendHeard();
  app.step = "confirm";
  app.countdown = 0;
  await drawForPress(refreshVoice);
}

/** Double while recording: changed his mind, nothing is sent. */
async function cancelRecording() {
  if (!app.recording) return;
  const dictating = app.dictating;
  app.recording = false;
  app.dictating = false;
  app.chunks = [];
  app.bytes = 0;
  app.catcher.reset();
  if (!app.handsFree) await app.bridge?.audioControl(false);
  if (dictating) return show("chat");
  app.step = "answer";
  app.wantSpecName = false;
  return app.log.length ? refreshVoice() : show(app.back);
}

async function sendHeard() {
  stopCountdown();
  // With a sheet open, "change her thumb hole to 31/32" changes that sheet.
  if (sheetOpen() && !app.wantSpecName) {
    const hear = (w: string) => spokenChange(w, app.spec!.snapshot, currentPart(), app.spanMode);
    let ch = hear(app.heard);
    // An answer to EDITH's question ("middle", "left") finishes the change asked before.
    if (app.changeAsked && (!ch || "ask" in ch)) {
      const both = hear(`${app.changeAsked} ${app.heard}`);
      if (both && (!("ask" in both) || !ch)) ch = both;
    }
    app.changeAsked = "";
    if (ch) return onSpokenChange(ch);
  }
  // Spec sheets are looked up right here, not by EDITH.
  const name = app.wantSpecName ? specRequest(`spec sheet ${app.heard}`) : specRequest(app.heard);
  if (name !== null) return openSpec(name);
  const turnId = app.turnId;
  const said = app.heard;
  turnClock.mark(turnId, "sent");
  app.step = "thinking";
  refreshVoice().catch((err) => console.warn("Voice box:", err));   // the question doesn't wait for the screen
  try {
    const out = await ask(edith(), said, app.place, { turn: turnId });
    if (turnId !== app.turnId) {
      // Doug started talking again meanwhile: the answer pops up when he's free, but doesn't take over the screen or speak.
      if (out.say) postEdithAnswer(turnId, said, out.say);
      return;
    }
    turnClock.mark(turnId, "answer");
    app.log.push(`You: ${said}`, `EDITH: ${out.say || "…"}`);
    if (out.say) talk(out.say, turnId);
    else reportTurn(turnId);
    app.done = out.done !== false;
    app.step = "answer";
    // He went back while she worked: the answer arrives as a pop-up (and is still spoken).
    if (app.page !== "voice") {
      app.heard = "";
      if (out.say) postEdithAnswer(turnId, said, out.say);
      if (app.done) loadData(false);
      return;
    }
    // Whatever was booked or added shows on the home list when we go back.
    if (app.done) loadData(false);
    if (app.handsFree) {
      if (!app.done) app.awaitUntil = Date.now() + ANSWER_WAIT_MS;
      else armHomeTimer();
    }
  } catch (err) {
    if (turnId !== app.turnId) return;
    app.step = "error";
    app.log.push(`Couldn't reach EDITH: ${(err as Error).message}`);
    talk("Sorry, I couldn't reach EDITH.");
    if (app.page !== "voice") postEdithAnswer(turnId, said, "I couldn't be reached. Ask again in a moment.");
  }
  app.heard = "";
  await paintVoice();
}

function postEdithAnswer(turnId: string, asked: string, said: string) {
  postNotice({ key: `e:${turnId}`, kind: "edith", who: "EDITH", body: said, at: Date.now(), level: "now", data: { asked, said } });
}

// ---------------------------------------------------------------------------
// Spec sheets: find the bowler, then show the sheet
// ---------------------------------------------------------------------------

async function openSpec(name: string) {
  const said = app.heard;
  app.heard = "";
  app.wantSpecName = false;
  if (!name) {
    // "Pull up a spec sheet": ask whose.
    app.wantSpecName = true;
    app.log.push(`You: ${said}`, "EDITH: Whose spec sheet?");
    talk("Whose spec sheet?");
    app.done = false;
    app.step = "answer";
    if (app.handsFree) app.awaitUntil = Date.now() + ANSWER_WAIT_MS;
    return refreshVoice();
  }
  app.heard = `Spec sheet: ${titleCase(name)}`;
  app.step = "thinking";
  const turn = app.turnId;
  await refreshVoice();
  if (turn !== app.turnId) return;
  app.heard = "";
  try {
    // The whole name first; if Deepgram spelled it oddly, the last name, then the first.
    let found: SpecBowler[] = [];
    for (const q of nameQueries(name)) {
      found = await findBowlers(q);
      if (turn !== app.turnId) return;   // Doug is already saying something else
      if (found.length) break;
    }
    const withSpecs = found.filter((b) => b.has_specs);
    app.done = true;
    if (!found.length) return specMessage(said, `I couldn't find a bowler named ${titleCase(name)}.`, turn);
    if (!withSpecs.length) {
      return specMessage(said, found.length === 1
        ? `${found[0].name} has no digital spec sheet yet.`
        : `None of the ${found.length} bowlers called ${titleCase(name)} has a digital spec sheet yet.`, turn);
    }
    if (withSpecs.length === 1) return await showSheet(withSpecs[0], said, turn);
    app.bowlers = withSpecs.slice(0, 20);
    if (app.page !== "voice") return specReady(turn, said, `${withSpecs.length} bowlers match ${titleCase(name)}. Open to pick one.`, () => show("pick"));
    return show("pick");
  } catch (err) {
    return specMessage(said, `Couldn't reach the spec sheets: ${(err as Error).message}`, turn);
  }
}

// He went back while it was looked up: it arrives as a pop-up instead of taking over the screen.
function specReady(turn: string, asked: string, said: string, open?: () => Promise<unknown>) {
  app.step = "answer";
  app.done = true;
  postNotice({ key: `e:${turn}`, kind: "edith", who: "EDITH", body: said, at: Date.now(), level: "now", data: { asked, said, open } });
}

/** `turn`: the question this answers; left out when Doug is waiting on this very screen. */
async function specMessage(said: string, say: string, turn = "") {
  if (turn && turn !== app.turnId) return;
  app.log.push(`You: ${said}`, `EDITH: ${say}`);
  talk(say);
  app.done = true;
  app.step = "answer";
  if (turn && app.page !== "voice") return specReady(turn, said, say);
  if (app.handsFree) armHomeTimer();
  return refreshVoice();
}

async function showSheet(bowler: SpecBowler, said: string, turn = "") {
  const sheet = await loadSpecSheet(bowler);
  if (turn && turn !== app.turnId) return;
  if (!sheet) return specMessage(said, `${bowler.name} has no digital spec sheet yet.`, turn);
  if (turn && app.page !== "voice") return specReady(turn, said, `${bowler.name}'s spec sheet is ready.`, () => openSheet(bowler, sheet));
  return openSheet(bowler, sheet);
}

async function openSheet(bowler: SpecBowler, sheet: NonNullable<Awaited<ReturnType<typeof loadSpecSheet>>>) {
  app.spec = sheet;
  app.specBowler = bowler;
  app.specPart = 0;
  app.spanMode = firstSpanMode(sheet.snapshot);
  app.step = "answer";
  app.done = true;
  return show("spec");
}

async function onSpecGesture(g: Gesture) {
  // Back is the hub or the dashboard: EDITH can be opened over a sheet, so app.back may be the sheet itself.
  if (!app.spec || g === "double") return show(app.root);
  if (g === "press") {
    const parts = specParts(app.spec.snapshot);
    if (app.specPart % parts.length === parts.length - 1) return openSpecEdit();
    app.specPart = (app.specPart + 1) % parts.length;
    // Each time the span comes round it starts on the type the sheet shows.
    if (currentPart() === "span") app.spanMode = firstSpanMode(app.spec.snapshot);
    return show("spec");
  }
  if ((g === "up" || g === "down") && currentPart() === "span") {
    const next = nextSpanMode(app.spec.snapshot, app.spanMode, g === "down" ? 1 : -1);
    if (next === app.spanMode) return;
    app.spanMode = next;
    // Only what changed: the numbers first (what he's looking for), then the selector.
    const s = app.spec.snapshot;
    const shown = JSON.parse(app.layoutShown || "{}") as { textObject?: { containerID: number; content: string }[] };
    const was = (id: number) => shown.textObject?.find((t) => t.containerID === id)?.content;
    const boxes: [number, string, string][] = [[3, "mspan", spanBox(s, "middle", app.spanMode)], [4, "rspan", spanBox(s, "ring", app.spanMode)],
      [2, "modes", spanSelector(s, app.spanMode)]];
    await Promise.all(boxes.filter(([id, , c]) => was(id) !== c).map(([id, name, content]) => {
      const t = shown.textObject?.find((x) => x.containerID === id);
      if (t) t.content = content;
      return app.bridge!.textContainerUpgrade({ containerID: id, containerName: name, content } as never);
    }));
    app.layoutShown = JSON.stringify(shown);
  }
}

// ---------------------------------------------------------------------------
// Voice: hands-free
// ---------------------------------------------------------------------------

function stopCountdown() {
  if (app.countdownTimer) clearInterval(app.countdownTimer);
  app.countdownTimer = 0;
  app.countdown = 0;
}

function clearHomeTimer() {
  if (app.homeTimer) clearTimeout(app.homeTimer);
  app.homeTimer = 0;
}

/** Only "Hey EDITH" and then nothing: close the box again. */
function armWaitTimer(ms = WAKE_WAIT_MS) {
  clearHomeTimer();
  app.homeTimer = setTimeout(() => {
    app.homeTimer = 0;
    if (app.step !== "waiting") return;
    if (app.busy || app.catcher.inFlight) return armWaitTimer(1000);   // working out what he just said
    app.step = "answer";
    if (app.page === "voice") show(app.back).catch(() => {});
  }, ms);
}

function armHomeTimer() {
  clearHomeTimer();
  app.homeTimer = setTimeout(() => {
    app.homeTimer = 0;
    if (app.page === "voice" && app.step === "answer" && app.done) show(app.back);
  }, BACK_HOME_MS);
}

// Show the words, count down, then send. Double press stops it.
async function confirmThenSend(words: string, seconds = COUNTDOWN) {
  app.heard = words;
  app.step = "confirm";
  app.countdown = seconds;
  app.countdownEnd = Date.now() + seconds * 1000;
  const turn = app.turnId;
  // Sent, stopped, or talking again: this countdown is over.
  const on = () => app.step === "confirm" && app.turnId === turn && !app.recording && app.countdown > 0;
  await drawForPress(refreshVoice);
  if (!on()) return;
  const timer = setInterval(() => {
    if (!on() || app.countdownTimer !== timer) { clearInterval(timer); return; }
    if (app.page !== "voice") {   // he's somewhere else: nothing goes unseen
      stopCountdown();
      app.heard = "";
      app.step = "answer";
      return;
    }
    app.countdown -= 1;
    if (app.countdown <= 0) { sendHeard().catch((err) => console.warn("EDITH:", err)); return; }
    paintVoice().catch(() => {});
  }, 1000);
  app.countdownTimer = timer;
}

// Busy screens don't listen: a phrase said over a countdown or while EDITH is
// working would only be noise.
const listening = () => app.handsFree && !app.recording && !app.busy
  && !["hearing", "confirm", "thinking"].includes(app.step);

async function onPhrase(chunks: Uint8Array[], guess: Promise<string> | null = null) {
  app.busy = true;
  const endedAt = Date.now();
  const spokenMs = (chunks.reduce((n, c) => n + c.length, 0) / 32000) * 1000;
  const before = app.turnId;
  try {
    // The words may already be on their way (worked out at the first 500 ms of quiet).
    const words = guess ? await guess : (await transcribe(edith(), toBase64(chunks))).heard || "";
    if (!words || app.recording || app.turnId !== before) return;   // a hold started meanwhile
    const awaiting = endedAt - spokenMs < app.awaitUntil;   // he started in time
    const w = wakeSplit(words);
    if (!w.woke && !awaiting) return;   // talk that isn't for EDITH
    const command = w.woke ? w.rest : words;
    clearHomeTimer();
    if (!command) {
      // Just "Hey EDITH": wait a moment for the rest.
      if (!awaiting) newConversationIfDone();
      app.awaitUntil = Date.now() + WAKE_WAIT_MS;
      app.step = "waiting";
      armWaitTimer();
      return refreshVoice();
    }
    if (!awaiting) newConversationIfDone();
    app.awaitUntil = 0;
    armSleep();
    app.turnId = newTurnId();
    turnClock.begin(app.turnId, endedAt - spokenMs);
    turnClock.mark(app.turnId, "release", endedAt - HANDS_FREE_QUIET_MS);
    turnClock.mark(app.turnId, "heard");
    const plan = planFor(command, true);
    if (plan === "now") {
      app.heard = command;
      sendHeard().catch((err) => console.warn("EDITH:", err));
      return;
    }
    await confirmThenSend(command, typeof plan === "number" ? plan : COUNTDOWN);
  } catch (err) {
    console.warn("Hands-free phrase not heard:", (err as Error).message);
  } finally {
    app.busy = false;
    app.catcher.reset();
  }
}

// An early guess at a hands-free phrase's words, started before the pause is over.
let earlyGuess: { id: number; words: Promise<string> } | null = null;
const HANDS_FREE_QUIET_MS = 900;

async function setHandsFree(on: boolean) {
  if (!app.bridge) return;
  if (on && !hasEdith()) {
    app.step = "error";
    app.log = ["Set the glasses code on your phone first."];
    return refreshVoice();
  }
  app.handsFree = on;
  app.catcher.reset();
  app.awaitUntil = 0;
  await app.bridge.setLocalStorage("handsfree", on ? "1" : "");
  if (on) await app.bridge.audioControl(true, AudioInputSource.Glasses);
  else if (!app.recording) await app.bridge.audioControl(false);
  // Rebuild to swap the menu's Start / Stop label and the footer hint.
  await show(app.page);
}

function onAudio(pcm: Uint8Array) {
  if (app.recording) {
    app.levels.push(pcmLevel(pcm));
    if (app.levels.length > 24) app.levels.splice(0, app.levels.length - 12);
    app.chunks.push(pcm);
    app.bytes += pcm.length;
    if (app.bytes >= MAX_AUDIO_BYTES) stopRecording();
    return;
  }
  if (!listening()) return;
  const step = app.catcher.feed(pcm);
  if (!step) return;
  if ("early" in step) {
    app.catcher.inFlight = true;
    const words = transcribe(edith(), toBase64(step.early)).then((o) => o.heard || "")
      .finally(() => { app.catcher.inFlight = false; });
    words.catch(() => {});   // used, or thrown away, below
    earlyGuess = { id: step.id, words };
    return;
  }
  if ("drop" in step) {
    if (earlyGuess?.id === step.drop) earlyGuess = null;   // Doug kept talking
    return;
  }
  const guess = step.useEarly !== null && earlyGuess?.id === step.useEarly ? earlyGuess.words : null;
  earlyGuess = null;
  onPhrase(step.done, guess);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

type Gesture = "press" | "double" | "hold" | "release" | "up" | "down" | null;

function gestureOf(ev: EvenHubEvent): Gesture {
  const inner = ev.listEvent || ev.textEvent;
  const type = inner ? inner.eventType : ev.sysEvent?.eventType;
  if (type === OsEventTypeList.LONG_PRESS_EVENT) return "hold";
  if (type === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) return "release";
  if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) return "double";
  // A swipe on a text box with nothing to scroll arrives as hitting its top or bottom.
  if (type === OsEventTypeList.SCROLL_TOP_EVENT) return "up";
  if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) return "down";
  // A press often comes with no type at all (0 dropped in transit): on a
  // list or text event, or as a bare system event naming only its source.
  if (type === OsEventTypeList.CLICK_EVENT) return "press";
  if (type === undefined && (inner || (ev.sysEvent && !ev.sysEvent.imuData))) return "press";
  return null;
}

const swipeGate = new SwipeGate();
// A double only ever goes back or cancels, so it also works when a page never made it to the glasses.
const pressReady = (g: Gesture) => (!app.painter || app.painter.pageOn() || (g === "double" && app.painter.settled()))
  && performance.now() >= (g === "double" ? app.doubleAfter : app.pressAfter);
/** Presses wait this long after something that a stray press could act on appears. */
const holdPresses = (ms = 400) => { app.pressAfter = performance.now() + ms; };
/** Draws a screen where a press sends or saves: presses count only once it's really there, plus a moment. */
async function drawForPress(draw: () => Promise<unknown>) {
  app.pressAfter = Infinity;
  try { await draw(); } finally { holdPresses(); }
}

async function onMenu(id: number) {
  if (id === 1) {
    await show("voice");
    return startRecording(false);
  }
  if (id === 2) {
    loadHubData(); if (app.page === "hub") work.load(false);
    // Refresh shows the newest rows of the list on screen, even if Doug was scrolling it.
    const page = app.page;
    if (page === "texts") { await loadChatsData(false); return app.page === page ? show(page) : undefined; }
    if (page === "mail") { await loadMailData(false); return app.page === page ? show(page) : undefined; }
    if (page === "alerts") { await Promise.all([loadChatsData(false), loadMailData(false), loadData(false)]); return app.page === page ? show(page) : undefined; }
    if (page === "appts" || page === "tickets" || page === "todos" || page === "column") {
      await loadData(false);
      return app.page === page ? show(page) : undefined;
    }
    if (app.page === "chat" && app.convo) { const c = app.chats?.find((x) => x.id === app.convo!.id); if (c) return openChat(c); }
    return loadData();
  }
  if (id === 3) {
    app.place = PLACES[(PLACES.indexOf(app.place) + 1) % PLACES.length];
    await app.bridge?.setLocalStorage("place", app.place);
    syncPhone();
    if (app.page === "dash") await refreshDash();
    return loadData();
  }
  if (id === 4) return setHandsFree(!app.handsFree);
  if (id === 5) {
    await show("voice");
    newConversationIfDone();
    app.wantSpecName = true;
    return startRecording(false);
  }
}

async function onEvent(ev: EvenHubEvent) {
  try { return await handleEvent(ev); } finally { syncImu(); }
}

async function handleEvent(ev: EvenHubEvent) {
  // The system's own events: the motion sensor, overlays opening and closing, EDITH being closed.
  const sys = ev.sysEvent;
  if (sys?.imuData) return onImu(sys.imuData as { x?: number; y?: number; z?: number });
  if (sys && (sys.eventType === OsEventTypeList.ABNORMAL_EXIT_EVENT || sys.eventType === OsEventTypeList.SYSTEM_EXIT_EVENT)) {
    app.bridge?.imuControl(false).catch(() => {});
    app.bridge?.audioControl(false).catch(() => {});
    return;
  }
  if (sys && (sys.eventType === OsEventTypeList.FOREGROUND_ENTER_EVENT || sys.eventType === OsEventTypeList.FOREGROUND_EXIT_EVENT)) return checkpoint();
  if (ev.audioEvent) {
    if (app.page === "work" && work.onAudio(ev.audioEvent.audioPcm)) return;
    return onAudio(ev.audioEvent.audioPcm);
  }
  if (ev.menuItemClickEvent?.itemID) {
    armSleep();
    return app.page === "work" ? work.onMenu(ev.menuItemClickEvent.itemID) : onMenu(ev.menuItemClickEvent.itemID);
  }
  const g = gestureOf(ev);
  if (!g) return;
  // Asleep: a touch only wakes the screen (holding to talk still works).
  if (app.asleep && g !== "hold" && g !== "release") return show(app.page);
  armSleep();
  // A press acts only on what is really on the glasses: not on a page still
  // on its way, nor in the moment after a pop-up or a "Press: send" appears.
  if ((g === "press" || g === "double") && !pressReady(g)) return;

  // Work Tickets runs its own screens; holding on its list still talks to EDITH.
  if (app.page === "work" && !(g === "hold" && work.atList())) {
    return work.onGesture(g as WorkGesture, ev.listEvent?.currentSelectItemIndex ?? 0);
  }

  // Holding on a text's pop-up: say a reply to that person.
  if (g === "hold" && app.page === "notice" && app.notice?.kind === "text"
    && app.chats?.find((c) => c.id === app.notice!.chatId)?.canReply) return replyToNotice(app.notice);
  // In a conversation, holding is saying your own reply.
  if (g === "hold" && (app.page === "chat" || (app.page === "textsend" && ["ready", "error"].includes(app.sendStep)))) {
    return startDictation(true);
  }
  if (g === "hold" && app.page === "textsend") return;
  if (g === "hold") return startRecording(true);   // brings the pop-up up already listening: one call
  if (g === "release") return app.holdToTalk ? stopRecording() : undefined;
  if (app.recording && g === "double") return cancelRecording();
  if (app.recording) return g === "press" ? stopRecording() : undefined;
  if (g === "up" || g === "down") {
    // One long swipe can arrive as several events: the first acts, the rest of it is folded.
    if (!swipeGate.accept(g, performance.now(), app.page === "specwheel" ? GATE_WHEEL : GATE_DEFAULT)) return;
    if (app.page === "glance") return leaveGlance();   // a touch keeps the glance page on
    if (app.page === "notice") {   // several waiting: the next one
      if (!app.notice) return;
      const next = app.notices.next({ ...noticeCtx(), free: true }, app.notice.key);
      if (!next) return;
      const i = app.noticeOf[0] + 1;
      return showNotice(next.notice, i, Math.max(app.noticeOf[1], i + next.total - 1));
    }
    if (app.page === "board") {
      const f = moveFocus(app.focus, g);
      if (f === app.focus && !app.said) return;
      app.focus = f;
      app.said = "";
      return redrawBoard();
    }
    if (app.page === "hub") {
      if (app.hubPlain) return;
      app.hubSel = moveSel(app.hubSel, g);
      return moveHubPick();
    }
    if (app.page === "specwheel") return onSpecEditGesture(g, 0);
    return app.page === "spec" ? onSpecGesture(g) : undefined;
  }

  if (app.page === "glance") {
    if (g === "press") return show(app.glanceFrom);
    if (g === "double") return show("hub");
    return;
  }
  if (app.page === "hub") {
    if (g === "double") return show("panel");   // the quick panel (Exit EDITH is in it)
    if (g !== "press") return;
    const a = app.hubPlain ? app.hubApps[ev.listEvent?.currentSelectItemIndex ?? 0] : app.hubApps[app.hubSel];
    return a ? openApp(a.id) : undefined;
  }
  if (app.page === "panel") {
    if (g === "double") return show("hub");
    if (g === "press") return onPanel(app.panelActs[ev.listEvent?.currentSelectItemIndex ?? 0]);   // index 0 arrives missing
    return;
  }
  if (app.page === "dash") {
    if (g === "double") return show("hub");
    if (g !== "press") return;
    const i = ev.listEvent?.currentSelectItemIndex ?? 0;
    return show(i === 1 ? "tickets" : "appts");
  }
  if (app.page === "appts" || app.page === "tickets") {
    if (g === "double") return show("dash");
    const row = app.rows[ev.listEvent?.currentSelectItemIndex ?? 0];   // index 0 arrives missing
    if (g === "press" && row?.detail) { app.detail = row.detail; return show("detail"); }
    return;
  }
  if (app.page === "detail") return g === "press" || g === "double" ? show(app.back) : undefined;
  if (app.page === "board") {
    if (g === "double") return show(app.root);
    if (g !== "press") return;
    if (!app.board && hasEdith()) return loadTodoData();   // "Couldn't load": press to retry
    return show(app.focus === 0 ? "todos" : "column");
  }
  if (app.page === "column") {
    if (g === "double") return show("board");
    const c = app.cards[ev.listEvent?.currentSelectItemIndex ?? 0];   // index 0 arrives missing
    if (g === "press" && c) { app.card = c; await show("card"); return holdPresses(600); }
    return;
  }
  if (app.page === "card") {
    if (g === "double") { app.card = null; return show("column"); }
    if (g === "press") return cardAction(app.actions[ev.listEvent?.currentSelectItemIndex ?? 0]);
    return;
  }
  if (app.page === "todos") {
    if (g === "double") return show("board");
    const row = app.todoRows[ev.listEvent?.currentSelectItemIndex ?? 0];   // index 0 arrives missing
    if (g === "press" && row?.todo) { app.todo = row.todo; app.todoFrom = "todos"; await show("todo"); return holdPresses(600); }
    if (g === "press" && !app.todos && hasEdith()) return loadTodoData();   // "Couldn't load": press to retry
    return;
  }
  if (app.page === "todo") {
    if (g === "double") return show(app.todoFrom);
    if (g === "press") return toggleTodo();
    return;
  }
  if (app.page === "texts") {
    if (g === "double") return show("hub");
    if (g !== "press") return;
    const c = app.chatsShown[ev.listEvent?.currentSelectItemIndex ?? 0];   // index 0 arrives missing
    if (c) return openChat(c);
    if (hasEdith()) return loadChatsData();   // "Couldn't load": press to retry
    return;
  }
  if (app.page === "chat") {
    if (g === "double") {
      app.convoGen++; app.convo = null;
      const to = app.chatFrom;
      await show(to);
      return to === "texts" || to === "alerts" ? loadChatsData() : undefined;
    }
    if (g === "press") return onChatAction(app.replyActs[ev.listEvent?.currentSelectItemIndex ?? 0]);
    return;
  }
  if (app.page === "textsend") {
    if (app.sendStep === "ready") {
      if (g === "press") return sendDraft();
      if (g === "double") return show("chat");
      return;
    }
    if (app.sendStep === "error" || app.sendStep === "sent") return g === "press" || g === "double" ? show("chat") : undefined;
    return;
  }
  if (app.page === "notice") {
    const n = app.notice;
    if (g === "press" && n) return openNotice(n);
    if (g === "press" || g === "double") return dismissNotice();
    return;
  }
  if (app.page === "alerts") {
    if (g === "double") return show("hub");
    if (g !== "press") return;
    const a = app.alertsShown[ev.listEvent?.currentSelectItemIndex ?? 0];   // index 0 arrives missing
    if (!a) return hasEdith() ? openAlerts() : undefined;              // "Couldn't load": press to retry
    return openAlert(a);
  }
  if (app.page === "mail") {
    if (g === "double") return show("hub");
    const m = app.mailShown[ev.listEvent?.currentSelectItemIndex ?? 0];
    if (g === "press" && m) { app.detail = mailDetail(m); return show("detail"); }
    if (g === "press" && !app.mail && hasEdith()) return loadMailData();
    return;
  }
  if (app.page === "spec") return onSpecGesture(g);
  if (app.page === "specedit" || app.page === "specwheel" || app.page === "specreview") {
    return onSpecEditGesture(g, ev.listEvent?.currentSelectItemIndex ?? 0);   // index 0 arrives missing
  }
  if (app.page === "pick") {
    if (g === "double") return show(app.root);
    const b = app.bowlers[ev.listEvent?.currentSelectItemIndex ?? 0];
    if (g === "press" && b) {
      try { return await showSheet(b, b.name); }
      catch (err) { await show("voice"); return specMessage(b.name, `Couldn't reach the spec sheets: ${(err as Error).message}`); }
    }
    return;
  }

  // Voice page.
  if (app.step === "confirm") {
    if (g === "press") return sendHeard();
    if (g === "double") {
      stopCountdown();
      app.heard = "";
      app.step = "answer";
      return app.log.length ? refreshVoice() : show(app.back);
    }
    return;
  }
  if (app.step === "waiting") {
    if (g === "double" || g === "press") { app.awaitUntil = 0; app.step = "answer"; return app.log.length ? refreshVoice() : show(app.back); }
    return;
  }
  // Leave EDITH while she works: back to where he was; her answer pops up when it's ready.
  if (app.step === "thinking" && g === "double") return show(app.back);
  if (app.step === "hearing" && g === "double") { app.step = "answer"; return show(app.back); }
  if (app.step === "thinking" || app.step === "hearing") return;
  if (g === "press" && (app.done || app.step === "error")) return show(app.back);
  if (g === "double") { app.awaitUntil = 0; return show(app.back); }   // the conversation waits; holding again carries on
}

// ---------------------------------------------------------------------------
// Phone screen: settings
// ---------------------------------------------------------------------------

function syncPhone() {
  const place = document.querySelector<HTMLSelectElement>("#place");
  const url = document.querySelector<HTMLInputElement>("#edithUrl");
  const code = document.querySelector<HTMLInputElement>("#edithCode");
  if (place) place.value = app.place;
  if (url && document.activeElement !== url) url.value = app.edithUrl;
  const sleep = document.querySelector<HTMLSelectElement>("#sleepAfter");
  if (sleep) sleep.value = String(app.sleepAfter);
  if (code && document.activeElement !== code) code.value = app.edithCode;
  const pops = document.querySelector<HTMLInputElement>("#popups");
  if (pops) pops.checked = app.popups;
  const mirrorBox = document.querySelector<HTMLInputElement>("#mirror");
  if (mirrorBox) mirrorBox.checked = mirror.on;
  const hm = document.querySelector<HTMLSelectElement>("#headMode");
  if (hm) hm.value = app.headMode;
  const hs = document.querySelector<HTMLSelectElement>("#headSense");
  if (hs) hs.value = app.headSense;
  const hf = document.querySelector<HTMLInputElement>("#headFlip");
  if (hf) hf.checked = app.headFlip;
  syncVoicePhone();
}

function syncVoicePhone() {
  const mode = document.querySelector<HTMLSelectElement>("#voiceMode");
  if (mode) mode.value = voice.mode;
  const rate = document.querySelector<HTMLSelectElement>("#voiceRate");
  if (rate) rate.value = String(voice.rate);
  const pick = document.querySelector<HTMLSelectElement>("#voiceName");
  if (!pick) return;
  const voices = voice.voices().filter((v) => /^en/i.test(v.lang));
  const best = pickVoice(voices);
  pick.replaceChildren(new Option(best ? `Best one (${best.name})` : "Best one", ""),
    ...voices.map((v) => new Option(`${v.name} (${v.lang})`, v.name)));
  pick.value = voices.some((v) => v.name === voice.voiceName) ? voice.voiceName : "";
}

function readVoicePhone() {
  const mode = document.querySelector<HTMLSelectElement>("#voiceMode")?.value as VoiceMode;
  voice.mode = VOICE_MODES.includes(mode) ? mode : "phone";
  voice.voiceName = document.querySelector<HTMLSelectElement>("#voiceName")?.value || "";
  const rate = Number(document.querySelector<HTMLSelectElement>("#voiceRate")?.value);
  voice.rate = rate >= 0.5 && rate <= 2 ? rate : 1;
}

function wireVoicePhone() {
  // iOS lets the page make sound only after a tap on it: any tap here counts.
  document.addEventListener("touchend", () => voice.unlock(), { once: true });
  document.addEventListener("click", () => voice.unlock(), { once: true });
  if (typeof speechSynthesis !== "undefined") speechSynthesis.addEventListener?.("voiceschanged", syncVoicePhone);
  document.querySelector<HTMLButtonElement>("#testVoice")?.addEventListener("click", async () => {
    const note = document.querySelector<HTMLElement>("#voiceNote");
    readVoicePhone();
    voice.unlock();
    if (voice.mode === "off") { if (note) note.textContent = "The voice is off."; return; }
    if (note) note.textContent = "Talking…";
    const who = await voice.say("This is EDITH. You'll hear my answers here.");
    if (note) note.textContent = who === "phone" ? "That was the phone's voice."
      : who === "mac" ? "That was the Mac's voice (the phone's didn't start)."
      : "Nothing played. Check the volume and the Mac mini, then try again.";
  });
}

function wirePhone() {
  const form = document.querySelector<HTMLFormElement>("#settings");
  const note = document.querySelector<HTMLElement>("#saved");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    app.place = (document.querySelector<HTMLSelectElement>("#place")?.value || "Valley") as Place;
    app.edithUrl = (document.querySelector<HTMLInputElement>("#edithUrl")?.value || "").trim() || EDITH_DEFAULT_URL;
    app.edithCode = (document.querySelector<HTMLInputElement>("#edithCode")?.value || "").replace(/\s+/g, "");
    await app.bridge?.setLocalStorage("place", app.place);
    const sleep = Number(document.querySelector<HTMLSelectElement>("#sleepAfter")?.value);
    app.sleepAfter = SLEEP_CHOICES.includes(sleep) ? sleep : SLEEP_DEFAULT;
    await app.bridge?.setLocalStorage("sleepAfter", String(app.sleepAfter));
    await app.bridge?.setLocalStorage("edithUrl", app.edithUrl);
    await app.bridge?.setLocalStorage("edithCode", app.edithCode);
    app.popups = document.querySelector<HTMLInputElement>("#popups")?.checked !== false;
    await app.bridge?.setLocalStorage("popups", app.popups ? "1" : "0");
    const mirrorOn = !!document.querySelector<HTMLInputElement>("#mirror")?.checked;
    await app.bridge?.setLocalStorage("mirror", mirrorOn ? "1" : "");
    mirror.setOn(mirrorOn && hasEdith());
    const hm = document.querySelector<HTMLSelectElement>("#headMode")?.value;
    app.headMode = hm === "off" || hm === "lookup" ? hm : "all";
    const hs = document.querySelector<HTMLSelectElement>("#headSense")?.value;
    app.headSense = hs === "easy" || hs === "firm" ? hs : "normal";
    app.headFlip = !!document.querySelector<HTMLInputElement>("#headFlip")?.checked;
    await app.bridge?.setLocalStorage("headMode", app.headMode);
    await app.bridge?.setLocalStorage("headSense", app.headSense);
    await app.bridge?.setLocalStorage("headFlip", app.headFlip ? "1" : "");
    syncImu();
    readVoicePhone();
    await app.bridge?.setLocalStorage("voiceMode", voice.mode);
    await app.bridge?.setLocalStorage("voiceName", voice.voiceName);
    await app.bridge?.setLocalStorage("voiceRate", String(voice.rate));
    if (note) note.textContent = "Saved. The glasses are updated.";
    await show(app.page === "todo" ? "todos" : app.page === "card" ? "column" : app.page === "voice" || app.page === "detail" ? app.back : app.page);
    await Promise.all([loadData(), loadHubData(), work.load(false)]);
  });
  wireVoicePhone();
  wireHeadTest();
  places.wirePhone();
}

// "Test head controls": a minute of live angles on the phone; the glasses ignore the head meanwhile.
let headTestTimer: ReturnType<typeof setTimeout> | 0 = 0;
function wireHeadTest() {
  const btn = document.querySelector<HTMLButtonElement>("#testHead");
  btn?.addEventListener("click", () => {
    const stop = () => {
      app.headTest = false;
      if (headTestTimer) clearTimeout(headTestTimer);
      headTestTimer = 0;
      if (btn) btn.textContent = "Test head controls";
      syncImu();
    };
    if (app.headTest) return stop();
    app.headTest = true;
    app.headFlip = !!document.querySelector<HTMLInputElement>("#headFlip")?.checked;
    const hs = document.querySelector<HTMLSelectElement>("#headSense")?.value;
    app.headSense = hs === "easy" || hs === "firm" ? hs : "normal";
    head.reset();
    headSaw = "";
    btn.textContent = "Stop the test";
    const box = document.querySelector<HTMLElement>("#headReadout");
    if (box) box.textContent = "Hold still a moment, then look up, nod twice, or tilt…";
    syncImu(true);
    headTestTimer = setTimeout(stop, 60000);
  });
}

// ---------------------------------------------------------------------------

async function main() {
  wirePhone();
  const v = document.querySelector<HTMLElement>("#version");
  if (v) v.textContent = `Version ${__APP_VERSION__}.`;
  const raw = await waitForEvenAppBridge();
  // Opened from the glasses' own menu or the phone's: the host says once, right after loading.
  raw.onLaunchSource((src) => { app.launchedFrom = src; console.info("EDITH opened from", src); });
  // Wrap order: the painter outside, so the mirror only sees what was really sent.
  const paint = painted(mirrored(raw, mirror));
  const bridge = paint.bridge;
  app.bridge = bridge;
  app.painter = paint.painter;
  (window as unknown as { __edithPaint?: Painter }).__edithPaint = paint.painter;   // for tools/feel.mjs
  // Every setting in one go: each read is a trip to the phone, so they're asked for together.
  const KEYS = ["password", "edithCode", "place", "handsfree", "edithUrl", "mirror", "sleepAfter", "seen", "noticeShown", "popups",
    "voiceMode", "voiceName", "voiceRate", "workPassword", "hubcache", "headMode", "headSense", "headFlip", "quietUntil"] as const;
  const got = await Promise.all(KEYS.map((k) => bridge.getLocalStorage(k).then((v) => v || "", () => "")));
  const st = Object.fromEntries(KEYS.map((k, i) => [k, got[i]])) as Record<(typeof KEYS)[number], string>;
  // Up to 0.4.0 there was also a box for the shop's password. Forget what was in
  // it, unless it's the glasses code (48 hex digits) pasted in the wrong box.
  const old = st.password;
  app.edithCode = st.edithCode || (/^[0-9a-f]{48}$/i.test(old) ? old : "");
  if (old) {
    bridge.setLocalStorage("edithCode", app.edithCode).catch(() => {});
    bridge.setLocalStorage("password", "").catch(() => {});
  }
  if (PLACES.includes(st.place as Place)) app.place = st.place as Place;
  app.handsFree = st.handsfree === "1" && hasEdith();
  app.edithUrl = st.edithUrl || EDITH_DEFAULT_URL;
  mirror.setOn(st.mirror === "1" && hasEdith());
  if (st.sleepAfter !== "" && SLEEP_CHOICES.includes(Number(st.sleepAfter))) app.sleepAfter = Number(st.sleepAfter);
  app.seen = readSeen(st.seen);
  try { app.notices = new Notices(JSON.parse(st.noticeShown || "[]")); } catch { /* none kept yet */ }
  app.popups = st.popups !== "0";
  if (VOICE_MODES.includes(st.voiceMode as VoiceMode)) voice.mode = st.voiceMode as VoiceMode;
  voice.voiceName = st.voiceName;
  const vRate = Number(st.voiceRate);
  if (vRate >= 0.5 && vRate <= 2) voice.rate = vRate;
  if (st.headMode === "off" || st.headMode === "lookup" || st.headMode === "all") app.headMode = st.headMode;
  if (st.headSense === "easy" || st.headSense === "firm") app.headSense = st.headSense;
  app.headFlip = st.headFlip === "1";
  app.quietUntil = Number(st.quietUntil) || 0;
  readHubCache(st.hubcache);
  syncPhone();
  // Up to 0.9.x Work Tickets had its own password; it now goes through the Mac.
  if (st.workPassword) bridge.setLocalStorage("workPassword", "").catch(() => {});

  // The hub paints at once, from what was kept last time.
  await bridge.createStartUpPageContainer(hubPage() as never);
  // Touches work straight away; the icons arrive while the data loads.
  bridge.onEvenHubEvent((ev) => { onEvent(ev).catch((err) => console.error(err)); });
  armSleep();
  app.hubSettled = true;
  sendTiles(true);
  // The glasses' battery after the first paint (it's another trip).
  bridge.getDeviceInfo().then((d) => {
    const b = d?.status?.batteryLevel;
    if (typeof b === "number" && b !== app.battery) { app.battery = b; redrawHub(); }
  }).catch(() => { /* no glasses yet */ });
  let link = "";
  bridge.onDeviceStatusChanged((st) => {
    if (typeof st.batteryLevel === "number" && st.batteryLevel !== app.battery) { app.battery = st.batteryLevel; redrawHub(); }
    const now = String(st.connectType ?? "");
    if (now && now !== link) {
      const back = now === "connected" && link !== "" && link !== "connected";
      link = now;
      if (back) reconnected().catch((err) => console.warn("Reconnect:", err));
    }
  });
  // The glasses mic can only open once the startup page exists.
  if (app.handsFree) await bridge.audioControl(true, AudioInputSource.Glasses);
  // The shop, the board and the mailbox don't wait for the phone's location;
  // only the weather does.
  await Promise.all([loadData(), loadWhere().then(loadHubData), work.load(false), loadMailData()]);
  app.hubLive = true;   // from now on the badges are the real ones
  redrawHub().catch(() => {});
  places.start().catch((err) => console.warn("Places:", err));
  // The clock and the boxes stay fresh while the app is open, like the wall board.
  setInterval(() => { if (!app.recording) loadData(); }, 60000);
  setInterval(() => { loadHubData(); }, HUB_EVERY_MS);
  setInterval(() => { if (app.page !== "work") work.load(false); }, WORK_EVERY_MS);
  setInterval(() => { loadWhere(); }, WHERE_EVERY_MS);
  setInterval(() => { checkWish().catch((err) => console.warn("Show me:", err)); }, WISH_EVERY_MS);
  // New texts every 15 s while awake, 30 s while the lenses are blank.
  const textsLoop = () => setTimeout(() => {
    pollTexts().catch((err) => console.warn("Texts:", err)).finally(textsLoop);
  }, app.asleep ? TEXTS_EVERY_MS : TEXTS_AWAKE_MS);
  textsLoop();
  // A notice that waited for Doug to be free gets its turn.
  setInterval(kickNotices, 2000);
  setInterval(() => { loadMailData().catch((err) => console.warn("Email:", err)); }, MAIL_EVERY_MS);
}

main().catch((err) => console.error("EDITH failed to start:", err));
