// Places and location reminders, the glasses' side. The rules, and working out
// that Doug arrived somewhere, live on the Mac (edith-agent places.mjs,
// reminders.mjs). This file does two things:
//
// - With "Notice when I arrive and leave" on (phone settings, off by default),
//   it sends the phone's spot to the Mac about once a minute while EDITH is open.
//   An iPhone Shortcut covers the times EDITH is closed.
// - It asks the Mac what went off, and offers each one to the pop-up once, then
//   keeps it in Alerts until Doug presses it.
//
// No SDK or network imports: main.ts passes them in, so the tests run this as-is.
import { clip } from "./shop.ts";

export interface ReminderItem { id: number; kind: string; place: string; event: "arrive" | "leave"; text: string; at: string }
export interface PlaceInfo {
  id: number; name: string; saved: boolean;
  shortcut: { arrive: string | null; leave: string | null };
  links: { arrive: string; leave: string };
}
export interface PlaceRule { id: number; text: string; paused: boolean }
export interface Fix { lat: number; lon: number; accuracy: number; age: number; moving: boolean }
export interface LocationLike { latitude: number; longitude: number; accuracy?: number; speed?: number; timestamp?: number }

export interface PlacesApi {
  places(): Promise<{ places: PlaceInfo[]; rules: PlaceRule[] }>;
  save(fix: Fix & { name: string }): Promise<{ say: string }>;
  where(fix: Fix): Promise<{ ran: number }>;
  reminders(): Promise<{ items: ReminderItem[] }>;
  seen(id: number): Promise<void>;
}

export interface PlacesHost {
  location(): Promise<LocationLike | null>;
  api: PlacesApi;
  ready(): boolean;                        // a glasses code is set (or the demo)
  popUp(item: ReminderItem): boolean;      // false: not now, offer it again next time
  changed(): void;                         // Alerts and the hub's badge should redraw
  store: { get(k: string): Promise<string>; set(k: string, v: string): Promise<void> };
}

export const WHERE_EVERY_MS = 60_000;
export const POLL_EVERY_MS = 30_000;
const POP_FOR_MS = 10 * 60_000;            // older than this goes to Alerts only
const LONG = 130;                          // the pop-up holds 140, quotes included
const NY = "America/New_York";

/** What the phone said, as the Mac wants it. null when it isn't a real spot. */
export function toFix(loc: LocationLike | null, now = Date.now()): Fix | null {
  if (!loc || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) return null;
  let age = 0;
  if (Number.isFinite(loc.timestamp) && loc.timestamp! > 0) {
    const ms = loc.timestamp! < 1e12 ? loc.timestamp! * 1000 : loc.timestamp!;   // seconds or milliseconds
    age = Math.max(0, Math.round((now - ms) / 1000));
  }
  return {
    lat: loc.latitude, lon: loc.longitude,
    accuracy: Number.isFinite(loc.accuracy) && loc.accuracy! > 0 ? Math.round(loc.accuracy!) : 100,
    age, moving: Number.isFinite(loc.speed) && loc.speed! > 9,   // over ~20 mph: driving past
  };
}

const time = (at: string) => new Date(at).toLocaleTimeString("en-US", { timeZone: NY, hour: "numeric", minute: "2-digit" });
const where = (r: ReminderItem) => (r.place ? `${r.event === "arrive" ? "At" : "Leaving"} ${r.place}` : "EDITH");
/** Too much for the pop-up: a list, or many words. A press opens it instead of finishing it. */
export const isLong = (r: ReminderItem) => r.text.length > LONG || r.text.includes("\n");

/** The pop-up's words (notify.ts lays them out). */
export function reminderWords(r: ReminderItem): { who: string; body: string; long: boolean } {
  const flat = clip(r.text.replace(/:\n/g, ": ").replace(/\n+/g, " · "), LONG);
  return { who: `${where(r)} · ${time(r.at)}`, body: r.kind === "remind" ? `"${flat}"` : flat, long: isLong(r) };
}

/** The detail page, the whole of it. */
export function reminderDetail(r: ReminderItem): string {
  return `${where(r)} · ${time(r.at)}\n\n${r.text}`;
}

/** The Alerts line (main.ts fits it to a list item). */
export const reminderLabel = (r: ReminderItem) => `● ${where(r)}: ${r.text.replace(/\s+/g, " ")}`;

/** A place on the phone's settings page. */
export function placeLine(p: PlaceInfo): string {
  const s = (x: string | null) => (x ? "working" : "not set up");
  return `${p.name} · ${p.saved ? "spot saved" : "no spot saved"} · Shortcut: arrive ${s(p.shortcut.arrive)}, leave ${s(p.shortcut.leave)}`;
}

export function createPlaces(host: PlacesHost) {
  let items: ReminderItem[] = [];
  let places: PlaceInfo[] = [];
  let on = false;
  let loaded = false;                      // false after a failed look: asked again each minute
  const offered = new Set<string>();       // "id:at" already shown in the pop-up
  let polling = false;

  async function poll(now = Date.now()) {
    if (!host.ready() || polling) return;
    polling = true;
    try {
      const next = (await host.api.reminders()).items || [];
      const was = items.map((i) => i.id).join();
      items = next;
      if (next.map((i) => i.id).join() !== was) host.changed();
      for (const r of [...next].reverse()) {   // oldest first
        const key = `${r.id}:${r.at}`;
        if (offered.has(key)) continue;
        if (now - Date.parse(r.at) > POP_FOR_MS) { offered.add(key); continue; }
        if (!host.popUp(r)) break;               // not now: try again on the next look
        offered.add(key);
        break;                                   // one at a time
      }
    } catch (err) {
      console.warn("Place reminders:", (err as Error).message);   // keep what we had
    } finally { polling = false; }
  }

  async function loadPlaces() {
    try { places = (await host.api.places()).places || []; loaded = true; } catch { loaded = false; }
  }

  async function sendWhere(now = Date.now()) {
    if (!host.ready()) return;
    // The Mac was off, or the glasses code came later: catch up, phone page too.
    if (!loaded) { await loadPlaces(); if (loaded) drawPhone().catch(() => {}); }
    if (!on || !places.some((p) => p.saved)) return;
    const fix = toFix(await host.location().catch(() => null), now);
    if (!fix) return;
    const { ran } = await host.api.where(fix).catch(() => ({ ran: 0 }));
    if (ran > 0) setTimeout(() => { poll().catch(() => {}); }, 1000);
  }

  async function done(id: number) {
    items = items.filter((i) => i.id !== id);
    host.changed();
    await host.api.seen(id).catch((err) => console.warn("Place reminders:", (err as Error).message));
  }

  // ---- the phone's settings page ----
  const $ = <T extends HTMLElement>(id: string) => (typeof document === "undefined" ? null : document.getElementById(id) as T | null);
  const note = (msg: string, id = "placesNote") => { const n = $(id); if (n) n.textContent = msg; };
  const copyNote = (msg: string) => note(msg, "copyNote");

  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); return copyNote("Copied. Now paste it in Shortcuts."); } catch { /* try the old way */ }
    const box = $<HTMLInputElement>("placeLink");
    if (!box) return;
    box.hidden = false;
    box.value = link;
    box.focus();
    box.select();
    try { if (document.execCommand("copy")) return copyNote("Copied. Now paste it in Shortcuts."); } catch { /* shown instead */ }
    copyNote("Press and hold the link to copy it.");
  }

  async function drawPhone() {
    const list = $("placesList"), rules = $("placesRules");
    if (!list || !rules) return;
    if (!host.ready()) { list.textContent = "Save the glasses code first."; return; }
    let info: { places: PlaceInfo[]; rules: PlaceRule[] };
    try { info = await host.api.places(); }
    catch (err) {
      const msg = (err as Error).message;
      list.textContent = /No such app endpoint/.test(msg) ? "Update EDITH on the Mac first." : `Couldn't load your places: ${msg}`;
      return;
    }
    places = info.places || [];
    loaded = true;
    list.textContent = "";
    if (!places.length) list.textContent = "No places yet. Save one below, or tell EDITH: \"Add a place called Main building.\"";
    for (const p of places) {
      const row = document.createElement("div");
      row.className = "place";
      const line = document.createElement("div");
      line.textContent = placeLine(p);
      row.append(line);
      for (const ev of ["arrive", "leave"] as const) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "small-button";
        b.textContent = `Copy ${ev} link`;
        b.addEventListener("click", () => { copy(p.links[ev]).catch(() => {}); });
        row.append(b);
      }
      list.append(row);
    }
    rules.textContent = "";
    for (const r of info.rules || []) {
      const li = document.createElement("li");
      li.textContent = `#${r.id}${r.paused ? " (paused)" : ""}: ${r.text}`;
      rules.append(li);
    }
  }

  function wirePhone() {
    const box = $<HTMLInputElement>("placesOn");
    box?.addEventListener("change", async () => {
      on = !!box.checked;
      await host.store.set("placesOn", on ? "1" : "");
      note(on ? "On. While EDITH is open, your Mac notices when you arrive and leave." : "Off.");
      if (on) { await loadPlaces(); await sendWhere(); }
    });
    $<HTMLFormElement>("placeSave")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = ($<HTMLInputElement>("placeName")?.value || "").trim();
      if (!name) return note("Give the place a name.");
      if (!host.ready()) return note("Save the glasses code first.");
      note("Finding where you are…");
      const fix = toFix(await host.location().catch(() => null));
      if (!fix) return note("The phone didn't say where you are. Allow location for the Even app, then try again.");
      try { note((await host.api.save({ ...fix, name })).say); await drawPhone(); }
      catch (err) { note((err as Error).message); }
    });
    $("placesRefresh")?.addEventListener("click", () => { drawPhone().catch(() => {}); });
  }

  async function start() {
    on = (await host.store.get("placesOn")) === "1";
    const box = $<HTMLInputElement>("placesOn");
    if (box) box.checked = on;
    await Promise.all([loadPlaces(), drawPhone(), poll()]);
    setInterval(() => { sendWhere().catch(() => {}); }, WHERE_EVERY_MS);
    setInterval(() => { poll().catch(() => {}); }, POLL_EVERY_MS);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") { sendWhere().catch(() => {}); poll().catch(() => {}); }
      });
    }
    await sendWhere();
  }

  return { items: () => items, start, poll, done, wirePhone, sendWhere, setOn: (v: boolean) => { on = v; } };
}
