# EDITH on the Even G2

Our own home screen for the glasses, with the apps we've made inside it.
(Even apps can't open each other, so this is one app with everything in it.)

## 0.10.0: feels like the glasses' OS

- **One painter** (`src/paint.ts`) in front of the bridge: the G2 takes one
  call at a time and the number of calls is what costs (page ~165 ms, text
  ~83 ms, picture ~100-250 ms). Waiting texts/pictures for the same box are
  replaced by newer ones, a new page drops what was waiting, presses wait
  until the page they act on is really drawn (and 400 ms after a pop-up or a
  "Press: send/save" screen appears).
- **Home in one call:** the icons are two 288 x 144 pictures that don't change
  with the pick; the pick is a ▶ ◀ text marker over them (`hubMarker` in
  `src/hub.ts`). After 400 ms at rest the picked circle brightens. The NOW
  line (`src/now.ts`) shows the top alert, else "All clear" only if every feed
  answered lately, else e.g. "Texts offline since 2:10p". The last hub data
  (no names or texts) is kept in `hubcache` and painted at once on start.
- **Quick panel:** double press on home (`panelPage`). Exit uses
  `shutDownPageContainer(0)`: picking it is the confirmation.
- **Swipe gate** (`src/gate.ts`): one long swipe moves one place on home, the
  board and spec sheets; the number wheel lets it run.
- **Lists that don't jump** (`src/layout-diff.ts`): a background refresh
  sends only changed texts; new rows under your finger wait ("3 new · menu:
  Refresh"), and presses act on the rows on screen.
- **Notices** (`src/notify.ts`): `postNotice()` is the one way anything pops
  up (texts, urgent email, appointments in 15 min, EDITH's late answers, and
  location/ticket reminders). Levels now / soon / quiet, folding per person,
  "1 of 3", held while busy, quiet hour, never twice (keys kept on the phone).
- **Movement** (`src/motion.ts`): mic level bar, thinking dots, countdown bar.
- **Head controls** (`src/head.ts`): look up (glance page while blank), nod
  twice (open), tilt (back). Accelerometer only, so no head shake. Settings
  and a live test on the phone page.

## The hub (home screen)

Laid out from Doug's sketch (0.7.0):

- **Top left:** the time, the date, and the name of the app the ring is on
  (with its count).
- **Top right:** the weather where the phone is (Open-Meteo, through the Mac;
  the app asks for location once, else the Mac's own `weather.lat/lon`), the
  glasses battery, and roughly how much Anthropic API money is left. There is
  no balance number for apps, so the Mac works it out from an Admin API key
  and the last top-up (edith-agent `docs/mac-setup.md`, "The glasses hub").
  What the box shows is `statusBox` in `src/hub.ts`.
- **Two rows of four round icons:** Pro Shop, Tickets (Work Tickets), To-do,
  Specs, then EDITH, Texts, Email, Calendar. Counts sit on the icon like a
  phone badge. **Swipe** moves the ▶ ◀ marker (wrapping around), **press**
  opens, double press inside an app comes back. Double press on the hub
  opens the quick panel (Exit EDITH is in it). Hold anywhere to talk to EDITH. Texts, Email and Calendar are
  placeholders for now. The apps and their order are `hubGrid` in
  `src/hub.ts`; the icons are drawn in `src/icons.ts`. A page can hold at
  most four images (288 x 144 each); since 0.10.0 there are two, each the
  left or right half of both rows.
- **Talking to EDITH pops up** in a box over the bottom of the screen you're
  on (hold anywhere), instead of taking over the whole display. The glasses
  draw boxes see-through, so whatever the box would cover is hidden while
  it's up; the top of the screen (clock, weather, credits, a list's title)
  stays. Double press or press when done to close it.
- **Apps:** Pro Shop, Work Tickets, To-do, Spec sheets, Talk to EDITH, each
  with a one-line count. Press to go in; double press inside comes back to the
  hub. Double press on the hub opens the quick
  panel. Hold anywhere to talk to EDITH.
- **Work Tickets** (`src/work/`): your IU19 helpdesk tickets. The Mac reads
  the helpdesk email (forwarded to a mailbox of its own) and builds the list
  (edith-agent `src/work.mjs`, set up with `edith work connect`); the glasses
  get it from the bridge with the glasses code. The last list shows at once
  and a fresh one loads behind it. Press a ticket, then Check off: it leaves
  the list right away and comes back with a note if the Mac refuses. Undo
  check-off and Refresh are in the menu. No replies for now. Ticket text never
  goes to EDITH's agent or voice, and passwords in tickets show as ••••.
  `?demo` has made-up tickets (`&checkfail` shows a refused check-off).
- "Hey Even, show the home screen" / "show my work tickets" switch to them
  while the app is open (`edith show hub` / `edith show work` on the Mac).

## Pro Shop

The day board and EDITH (the shop's voice assistant, Jarvis on the shop
laptop) on your glasses.

- **Dashboard** (Pro Shop's main screen): the time and date, today's appointments
  and the next one coming, and open tickets with the urgent and overdue ones
  first. Below that: **All appointments** and **All tickets** (to-do is its own icon on the hub).
  Swipe to move, press to open. Double press here goes back to the hub.
- **All appointments** lists every booking from today out two weeks;
  **All tickets** lists every open ticket. Press one for its details. Double
  press goes back.
- **Talk to EDITH from any screen.** Hold, talk, release. The glasses show
  what they heard: press to send, hold to say it again, double press to drop it.
  EDITH can:
  - check, book and change appointments
  - check, **add, change and delete orders**
  - add, change and **delete work orders**
  - make, **find, change and delete Square invoices** (drafts are deleted,
    sent unpaid ones are cancelled, paid ones are left alone)

  Every delete is read back to you first and needs a "yes". Deleted orders and
  work orders are only hidden (`deleted_at`), so they can be brought back.
- **Spec sheets.** Hold and say "pull up the spec sheet for Joe Sutton" (or
  "show me Joe Sutton's specs", or menu → **Spec sheet** and just say the
  name). The app finds the bowler in ProshopSpeccy; if more than one matches,
  pick from the list. The sheet shows in three parts:
  1. **Fingers:** reverse, lateral and forward pitch for each finger on the
     outside, grip size (with grip number), hole size, grip brand and inserts
     in the middle, grips and bridge underneath. Middle finger on the left,
     ring on the right, like the paper sheet.
  2. **Span:** middle and ring. **Swipe** to switch between **F**ull, **C**ut
     to cut and **CTO** (cut to outer); only the ones measured are offered,
     and it opens on the one the sheet shows.
  3. **Thumb:** forward, reverse, left and right pitch around the slug and
     hole size, with the insert type.

  **Press** for the next part, **double press** to go back (to the hub, or the dashboard if you came from Pro Shop).
  No-thumb sheets only have the fingers. They're looked up directly, not by
  EDITH, so they don't use Claude at all.

  **Changing a number.** Press after the last part for **Change a number**:
  every span, pitch, hole, grip size, bridge and slug on the sheet with what
  it says now. Press one for its wheel (the same values as ProshopSpeccy's
  editor: spans 2 to 6 in 1/32, pitches 0 to 2 in 1/32 with the direction,
  holes 1/4 to 1 1/4 in 1/64, and so on). **Swipe** to turn it, **press** to
  see *Was* and *New* side by side, **press again** to save, **double press**
  to keep turning. Nothing is saved before that last press. The save goes
  through ProshopSpeccy's own `save_fit_revision`: a new revision with the
  note "Changed on the glasses: …", the old one kept in its history. If the
  sheet was changed at the shop since it was opened, the save is refused and
  the newer sheet is loaded. Text (notes, ovals, brands) isn't changed here.

  **By voice.** With a sheet open, hold and say the change: "change her thumb
  hole to 31/32", "middle span cut to cut four and fifteen thirty-seconds",
  "ring lateral pitch 3/8 right". It goes to the same Was / New screen, with
  the bowler's name, and saves only on the press. Fractions are understood
  the ways Deepgram writes them ("31, 30 seconds", "31 32nds", "five
  sixteenths", "47 64ths", "four and a half"). The part on screen fills in
  what's left out ("hole" on the thumb part is the thumb hole); a pitch keeps
  its direction unless you say one. If it isn't clear which number, or the
  size isn't one ProshopSpeccy takes, EDITH asks, and the answer ("middle")
  finishes the change. Say just "change the thumb hole" to open its wheel.
- **Hands-free** (menu → Start hands-free): the mic stays open while the app
  is open. Say "Hey EDITH, make a work order for…". The words show with a 3
  second countdown, then send. Double press stops it, and press sends it right
  away. When EDITH asks you something, just answer within 30 seconds; you don't
  need the wake word. Each phrase is only sent for transcription when someone
  is actually talking, which costs about 25¢ an hour of real speech and uses
  more glasses battery.
- **To-do** (its icon on the hub) opens Doug's
  **board**, the same one as Punchlist: a strip for the to-do list on top,
  then **Backlog, To Do, Doing, Done** side by side, each with its count and
  the first cards. Swipe to move the bright box, press to open it, double
  press to go back.
  - **A column** lists its cards (with tasks done, e.g. 1/2, and due date).
    Press one to open it.
  - **A card** shows its column, due date, tags and notes, then what you can
    do: **▶ Move to** the next column (listed first), the other columns, and
    its tasks (press one to tick it off, or put it back). A moved card lands
    on top of its new column and the board shows where it went.
  - **The strip** opens the plain to-do list: overdue first, then today,
    coming up, no date; starred first; ones finished today at the bottom.
    Press one for its details, press again to tick it off.
  It comes from the EDITH Mac mini at home over Tailscale (`edith-agent`
  bridge: `/app/board`, `/app/projects/move`, `/app/todos`), so Tailscale has
  to be on. A Mac that's not updated yet says "update EDITH on the Mac" in
  the columns; the to-do list strip still works.
- **"Show me…"**: while this app is open, "Hey Even, show my to-dos" (or the
  appointments, tickets, dashboard, or "Austin Smith's spec sheet") switches
  the glasses there within a few seconds. Even doesn't let an agent open an
  app, so EDITH leaves a note on the Mac (`edith show`) that this app checks
  every 4 seconds.
- **Sleep:** after a set time with no touch (phone setting: 30 s to 10 min, or
  never; default 2 min) the lenses go blank. The SDK can't turn the display off,
  but a page with nothing on it lights no pixels. Any touch wakes it where you
  were (an EDITH answer or a detail card wakes to the dashboard or list
  instead), and that first touch does nothing else. Hold to talk works straight
  from sleep; "show me…" and hands-free "Hey EDITH" wake it too. The app keeps
  running; double press on the dashboard to really exit.
- **Menu** (tap, then long press): Talk to EDITH, Spec sheet, To-do, Start/Stop hands-free,
  Refresh, Switch house (Valley, South Side, Both).
- **Who answers:** the EDITH Mac mini. Whisper turns your words into text there,
  and OpenClaw, the agent behind "Hey Even", answers. With the Mac off there is
  no voice; the appointments, tickets and spec sheets still load.
- **Phone screen:** the glasses code (the same one as the Even app's custom agent), the house, and
  the Mac mini's address (already filled in). Fill them in once.

## Mirror on your computer

Phone settings > **Mirror the glasses to my computer**, then Save. While it's
on, every screen the app sends the glasses is also sent (after the glasses
have it, so they're never slowed) to the Mac mini, and
`http://100.125.75.56:8790/mirror` on any computer with Tailscale redraws it
live. The page asks once for the glasses code. The Mac keeps only the newest
screen, in memory, and forgets it after 10 minutes or when the mirror is
switched off. Code: `src/mirror.ts` here, `src/mirror.mjs` in edith-agent.

Lists move their highlight on the glasses without telling the app, so the
mirror's highlight catches up on the next press; text that scrolls inside its
box is shown from the top. Pages from the Even system itself (its menu, its
exit dialog, notifications) aren't drawn by this app and don't show.

## How it fits together

```
G2 mic → phone (this app) → EDITH Mac mini (Tailscale): Whisper turns the audio into words
       → you confirm on the glasses → OpenClaw on the Mac does it, says what it did
Home list ← Supabase REST, read-only, with the web app's publishable key
Spec sheets ← ProshopSpeccy's Supabase REST with its publishable key; changes → its save_fit_revision
```

Spec sheets only load while the Pro Shop in ProshopSpeccy is in open-link
mode (`shops.open_access`), the same setting that lets its web app work
without signing in (saves made that way show as "Shared link" in its
history). Turn that off and the glasses get "Couldn't reach the spec
sheets".

The app holds no secret of its own: the glasses code is typed on the phone and
kept in the Even app's storage for this app. For shop work OpenClaw calls the
`alexa-work-order` function in Supabase, whose password stays on the Mac.

## Run it

Needs Node 20+ and, once: `npm install -g @evenrealities/evenhub-cli @evenrealities/evenhub-simulator`.

```bash
cd g2
npm install
npm run dev                      # dev server on port 5173
evenhub-simulator "http://localhost:5173/?demo"   # made-up data, no network needed
```

`?demo` fills the list with sample rows and fakes Jarvis, so the screens and
gestures can be tried anywhere. Add `&heard=spec+sheet+for+sample` and hold
to talk to try the spec sheet with two made-up bowlers. Without it the app reads the real shop data.

**On the glasses** (phone and computer on the same Wi-Fi):

```bash
evenhub qr --url "http://<your computer's LAN IP>:5173"
```

Scan it from the Even app's Even Hub tab (Developer Mode: sign in at
hub.evenrealities.com once, then force-quit and reopen the app). On Windows,
allow inbound TCP 5173 on the Private profile if the phone can't connect.

**Install it for real** (stays on the glasses menu, no computer needed):

```bash
evenhub login
npm run pack                     # builds edith.ehpk
evenhub create edith.ehpk --name "EDITH" --tagline "Your apps on your glasses"   # first time
evenhub upload edith.ehpk -m "What changed"                                      # after that (same package id as Pro Shop, so it updates it)
```

Then promote the build to Beta and add yourself as a tester (see the Even Hub
docs, Beta Testing). It never has to be submitted to the public store.

## Tests

```bash
npm test             # list building, times, audio encoding
```

The Jarvis side is tested with the rest of the repo: `node --test tests/*.test.cjs`.

## Places (location reminders)

`src/places.ts`. Doug tells EDITH "when I get back to main building, email me
what I did on tickets"; the rules and the arrive/leave logic live on the Mac
(edith-agent `places.mjs`, `reminders.mjs`). An iPhone Shortcut (Arrive/Leave,
Run Immediately, Get Contents of URL) reports arrivals with EDITH closed; the
links come from the phone settings, Places. With "Notice when I arrive and
leave" on (off by default) the open app sends the phone's exact spot to the Mac
once a minute; otherwise only the weather's spot, rounded to about a mile, goes.
What went off pops up once (place pop-up, marked `place pop-up (0.9.1)` in
main.ts) and stays in Alerts until pressed.

