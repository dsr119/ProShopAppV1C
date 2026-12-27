// How EDITH feels, in numbers: drives the real app (demo data) in a headless
// browser against a fake Even host that costs what the real G2 costs, and
// prints, for each gesture, how many glasses calls it took and how long until
// the first thing changed on the glasses and until everything was settled.
//
//   npm run dev            (in another terminal; or give a URL)
//   node tools/feel.mjs [http://localhost:5173/?demo]
//
// Measured on real G2 glasses by others: calls are serial; a page rebuild
// ~165 ms; a text update ~83 ms; a picture ~104 ms + 4 ms per KB of 4-bit
// grey. Everything else (storage, mic, sensor) ~5 ms and isn't counted.
// To compare with an older version, run that version's dev server on another
// port (a git worktree) and point this at it.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = await import("playwright"); }
const { chromium } = playwright;

const url = process.argv[2] || "http://localhost:5173/?demo";
const COST = { rebuildPageContainer: 165, textContainerUpgrade: 83 };
const DRAW = new Set(["rebuildPageContainer", "textContainerUpgrade", "updateImageRawData", "createStartUpPageContainer"]);

const browser = await chromium.launch().catch(() => chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }));
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.addInitScript(({ COST, DRAW }) => {
  const draw = new Set(DRAW);
  const log = (window.__host = []);
  let chain = Promise.resolve();
  window.flutter_inappwebview = {
    callHandler: (_name, payload) => {
      const q = typeof payload === "string" ? JSON.parse(payload) : payload;
      const m = q.method;
      if (!draw.has(m)) {
        if (m === "getLocalStorage") return Promise.resolve("");
        if (m === "getAppLocation") return Promise.resolve(null);
        return new Promise((r) => setTimeout(() => r(true), 5));
      }
      // The glasses take one drawing call at a time.
      const asked = performance.now();
      const job = chain.then(async () => {
        const start = performance.now();
        const bytes = Array.isArray(q.data?.imageData) ? q.data.imageData.length : 0;
        const ms = m === "updateImageRawData" ? 104 + 4 * (bytes / 2 / 1024) : m === "createStartUpPageContainer" ? 165 : COST[m];
        await new Promise((r) => setTimeout(r, ms));
        log.push({ m, asked, start, end: performance.now(), id: q.data?.containerID ?? null });
        return m === "updateImageRawData" ? "success" : m === "createStartUpPageContainer" ? 0 : true;
      });
      chain = job.catch(() => {});
      return job;
    },
  };
}, { COST, DRAW: [...DRAW] });

await page.goto(url);
await page.waitForTimeout(4000);   // start-up and the demo data

const send = (type, jsonData) => page.evaluate(([type, jsonData]) => {
  window._listenEvenAppMessage({ method: "evenHubEvent", data: { type, jsonData } });
}, [type, jsonData]);
const now = () => page.evaluate(() => performance.now());
const ev = (eventType, extra = {}) => ({ type: "textEvent", jsonData: { containerID: 1, eventType, ...extra } });
const list = (index) => ({ type: "listEvent", jsonData: { containerID: 2, currentSelectItemIndex: index, eventType: 0 } });

async function measure(name, steps, o = {}) {
  const t0 = await now();
  const sent = [];
  for (const s of steps) {
    if (typeof s === "number") await page.waitForTimeout(s);
    else { sent.push(await now()); await send(s.type, s.jsonData); }
  }
  // Settled: nothing drawn for 900 ms (longer than any settle timer).
  let last = -1;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(300);
    const st = await page.evaluate(([t0]) => {
      const mine = window.__host.filter((c) => c.asked >= t0);
      return { n: mine.length, lastEnd: mine.length ? Math.max(...mine.map((c) => c.end)) : null, now: performance.now() };
    }, [t0]);
    if (st.n === last && (st.lastEnd === null || st.now - st.lastEnd > 900)) break;
    last = st.n;
  }
  const calls = await page.evaluate(([t0]) => window.__host.filter((c) => c.asked >= t0), [t0]);
  const first = calls.length ? Math.min(...calls.map((c) => c.end)) - t0 : null;
  const settled = calls.length ? Math.max(...calls.map((c) => c.end)) - t0 : null;
  // On home: how long until the pick visibly moved, for the slowest swipe of
  // the gesture (the ring picture before 0.10.0, the ▶ ◀ marker text after).
// A long swipe is one swipe: timed from its first event.
  const pickCalls = calls.filter((c) => c.m === "updateImageRawData" || (c.m === "textContainerUpgrade" && c.id === 4));
  const pick = name.startsWith("home") && pickCalls.length
    ? Math.round(Math.max(...(o.oneSwipe ? sent.slice(0, 1) : sent).map((t) => { const c = pickCalls.find((x) => x.end > t); return c ? c.end - t : NaN; }).filter((x) => !Number.isNaN(x))))
    : "-";
  const kinds = calls.map((c) => ({ rebuildPageContainer: "P", textContainerUpgrade: "T", updateImageRawData: "I" }[c.m] || "?")).join("");
  return { name, pick, calls: calls.length, kinds, first: first === null ? "-" : Math.round(first), settled: settled === null ? "-" : Math.round(settled) };
}

const rows = [];
rows.push(await measure("home: swipe once", [ev(2)]));
await page.waitForTimeout(800);
rows.push(await measure("home: one long swipe (3 events)", [ev(2), 60, ev(2), 60, ev(2)], { oneSwipe: true }));
await page.waitForTimeout(800);
rows.push(await measure("home: swipe back", [ev(1)]));
await page.waitForTimeout(800);
rows.push(await measure("home: 4 quick swipes", [ev(2), 250, ev(2), 250, ev(2), 250, ev(2)]));
await page.waitForTimeout(800);
// Start again, so the pick is on the first circle (Pro Shop) in every version.
await page.reload();
await page.waitForTimeout(4000);
rows.push(await measure("hold: EDITH pop-up up", [ev(9)]));
rows.push(await measure("release: words heard", [ev(10)]));
rows.push(await measure("double: back", [ev(3)]));
await page.waitForTimeout(800);
rows.push(await measure("press: open the app", [ev(0)]));
await page.waitForTimeout(800);
rows.push(await measure("double: back home", [{ type: "listEvent", jsonData: { containerID: 4, eventType: 3 } }]));
await page.waitForTimeout(800);
rows.push(await measure("double on home", [ev(3)]));
await page.waitForTimeout(800);
rows.push(await measure("press (panel: Alerts / exit dialog)", [list(0)]));

console.log(`\nEDITH feel · ${url}`);
console.log("gesture".padEnd(38), "calls".padStart(5), "first ms".padStart(9), "pick ms".padStart(8), "settled ms".padStart(11), "  calls (P page, T text, I picture)");
for (const r of rows) console.log(r.name.padEnd(38), String(r.calls).padStart(5), String(r.first).padStart(9), String(r.pick).padStart(8), String(r.settled).padStart(11), " ", r.kinds);
console.log("first ms: until the first glasses call that changes the screen ends. pick ms: home only, until the pick visibly moved");
console.log("(worst swipe of the gesture). settled ms: until the last call ends.");
if (errors.length) console.log("\nPage errors:", errors.slice(0, 5));
await browser.close();
