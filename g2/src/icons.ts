// The hub's round app icons, drawn on a canvas in the phone's web view and
// sent to the glasses as raw 8-bit grey (one byte a pixel; the glasses turn
// it into their 16 greens). Two images of 288 x 144 (the most a page can hold
// is four, each at most 288 x 144): the left one holds the first two circles
// of both rows, the right one the last two. The icons don't show which one is
// picked (the ▶ ◀ text marker over them does, so a swipe is one text call);
// only when the pick has rested does the picked circle brighten ("settle").
import type { AppId, HubApp } from "./hub";

export const TILE_W = 288, TILE_H = 144;
export const TILE_R = 20;              // circle radius
export const TILE_CY = [24, 105];      // circle centres down the image: 81 px apart = exactly three text lines
export const TILE_CX = [72, 216];      // circle centres across the image

type Ctx = CanvasRenderingContext2D;

// Each icon fits in a 30 x 30 square around (0, 0).
const ICONS: Record<AppId, (c: Ctx) => void> = {
  shop(c) {                           // a bowling ball
    c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke();
    for (const [x, y] of [[-4, -6], [3, -7], [0, 1]]) { c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill(); }
  },
  work(c) {                           // a ticket stub
    c.beginPath();
    c.moveTo(-14, -8); c.lineTo(14, -8); c.lineTo(14, -3); c.arc(14, 0, 3, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(14, 8); c.lineTo(-14, 8); c.lineTo(-14, 3); c.arc(-14, 0, 3, Math.PI / 2, -Math.PI / 2, true); c.closePath(); c.stroke();
    c.setLineDash([2, 3]); c.beginPath(); c.moveTo(5, -7); c.lineTo(5, 7); c.stroke(); c.setLineDash([]);
  },
  todo(c) {                           // three ticked lines
    for (const y of [-9, 0, 9]) {
      c.strokeRect(-13, y - 3, 6, 6);
      c.beginPath(); c.moveTo(-3, y); c.lineTo(13, y); c.stroke();
    }
    c.beginPath(); c.moveTo(-12, -9); c.lineTo(-10, -7); c.lineTo(-7, -12); c.stroke();
  },
  spec(c) {                           // a ruler
    c.save(); c.rotate(-Math.PI / 4);
    c.strokeRect(-15, -5, 30, 10);
    for (let x = -11; x <= 11; x += 4) { c.beginPath(); c.moveTo(x, -5); c.lineTo(x, x % 8 === 1 ? 1 : -1); c.stroke(); }
    c.restore();
  },
  edith(c) {                          // a microphone
    c.beginPath(); c.roundRect(-5, -14, 10, 17, 5); c.stroke();
    c.beginPath(); c.arc(0, -3, 9, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.beginPath(); c.moveTo(0, 6); c.lineTo(0, 12); c.moveTo(-6, 12); c.lineTo(6, 12); c.stroke();
  },
  texts(c) {                          // a speech bubble
    c.beginPath(); c.roundRect(-14, -11, 28, 18, 6); c.stroke();
    c.beginPath(); c.moveTo(-6, 7); c.lineTo(-9, 13); c.lineTo(0, 7); c.stroke();
  },
  email(c) {                          // an envelope
    c.strokeRect(-14, -9, 28, 18);
    c.beginPath(); c.moveTo(-14, -9); c.lineTo(0, 3); c.lineTo(14, -9); c.stroke();
  },
  alerts(c) {                         // a bell
    c.beginPath();
    c.moveTo(-11, 8); c.quadraticCurveTo(-8, 4, -8, -2); c.arc(0, -3, 8, Math.PI, 0); c.quadraticCurveTo(8, 4, 11, 8); c.closePath(); c.stroke();
    c.beginPath(); c.arc(0, 11, 3, 0, Math.PI); c.stroke();
    c.beginPath(); c.moveTo(0, -11); c.lineTo(0, -13); c.stroke();
  },
};

const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Draws one image: four circles (two per row); `selected` 0-3 is the bright one, -1 none. */
export function drawTile(c: Ctx, apps: HubApp[], selected: number): void {
  const R = TILE_R;
  c.fillStyle = "#000";
  c.fillRect(0, 0, TILE_W, TILE_H);
  c.lineCap = "round"; c.lineJoin = "round";
  apps.forEach((a, i) => {
    const on = i === selected;
    const cx = TILE_CX[i % 2], cy = TILE_CY[Math.floor(i / 2)];
    const bright = on ? 255 : a.soon ? 55 : 120;
    c.save();
    c.translate(cx, cy);
    // The ring: thick and bright on the one the pick has rested on.
    c.strokeStyle = grey(bright);
    c.lineWidth = on ? 3.5 : 2;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
    // The icon, a little smaller than the 30 px it's drawn for.
    c.strokeStyle = grey(bright); c.fillStyle = grey(bright);
    c.lineWidth = 2;
    c.save(); c.scale(0.8, 0.8); ICONS[a.id](c); c.restore();
    // A count, like a phone's badge.
    if (a.badge) {
      c.fillStyle = "#000"; c.beginPath(); c.arc(R - 1, -R + 5, 9, 0, Math.PI * 2); c.fill();
      c.strokeStyle = grey(Math.max(bright, 180)); c.lineWidth = 1.5; c.beginPath(); c.arc(R - 1, -R + 5, 8, 0, Math.PI * 2); c.stroke();
      c.fillStyle = grey(Math.max(bright, 200)); c.font = "bold 11px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(a.badge.length > 2 ? "99" : a.badge, R - 1, -R + 6);
    }
    c.restore();
    // The name underneath.
    c.fillStyle = grey(on ? 255 : a.soon ? 70 : 140);
    c.font = `${on ? "bold " : ""}14px sans-serif`;
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillText(a.label, cx, cy + R + 15);
  });
}

let canvas: HTMLCanvasElement | null = null;
const drawn = new Map<string, number[]>();   // a look already drawn needs no new drawing

/** The image as one byte of grey per pixel, row by row. `key` names the look, for reuse. */
export function tileBytes(apps: HubApp[], selected: number, key = ""): number[] {
  const kept = key ? drawn.get(key) : undefined;
  if (kept) return kept;
  canvas ??= Object.assign(document.createElement("canvas"), { width: TILE_W, height: TILE_H });
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  drawTile(c, apps, selected);
  const rgba = c.getImageData(0, 0, TILE_W, TILE_H).data;
  const out = new Array<number>(TILE_W * TILE_H);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  if (key) { if (drawn.size > 40) drawn.clear(); drawn.set(key, out); }
  return out;
}

// The pop-up's eye-catcher: a small solid icon of what came in, at the
// pop-up's left edge. It blinks twice when the pop-up appears (a solid shape
// switching on and off catches the eye; brightness alone barely shows on glass).
export const NOTICE_ICON = 40;
const SOLID: Record<string, (c: Ctx) => void> = {
  text(c) { c.beginPath(); c.roundRect(-16, -13, 32, 22, 7); c.fill(); c.beginPath(); c.moveTo(-8, 8); c.lineTo(-12, 16); c.lineTo(2, 8); c.fill(); },
  mail(c) {
    c.fillRect(-17, -12, 34, 24);
    c.strokeStyle = "#000"; c.lineWidth = 3; c.beginPath(); c.moveTo(-17, -12); c.lineTo(0, 2); c.lineTo(17, -12); c.stroke();
  },
  appt(c) {
    c.beginPath(); c.arc(0, 0, 17, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#000"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, 0); c.lineTo(8, 5); c.stroke();
  },
  edith(c) { c.beginPath(); c.roundRect(-7, -17, 14, 24, 7); c.fill(); c.fillRect(-2, 7, 4, 8); c.fillRect(-9, 14, 18, 4); },
  place(c) {
    c.beginPath(); c.arc(0, -5, 12, Math.PI, 0); c.lineTo(0, 18); c.closePath(); c.fill();
    c.fillStyle = "#000"; c.beginPath(); c.arc(0, -5, 4, 0, Math.PI * 2); c.fill();
  },
  ticket(c) { c.fillRect(-17, -10, 34, 20); c.fillStyle = "#000"; c.beginPath(); c.arc(-17, 0, 4, 0, Math.PI * 2); c.arc(17, 0, 4, 0, Math.PI * 2); c.fill(); },
  todo(c) {
    c.fillRect(-15, -15, 30, 30);
    c.strokeStyle = "#000"; c.lineWidth = 4; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-2, 7); c.lineTo(9, -7); c.stroke();
  },
};

let small: HTMLCanvasElement | null = null;
const solidDrawn = new Map<string, number[]>();

/** The pop-up icon as grey bytes; `on` false is all black (the blink's off frame). */
export function noticeIconBytes(kind: string, on = true): number[] {
  const key = `${kind}:${on}`;
  const kept = solidDrawn.get(key);
  if (kept) return kept;
  const n = NOTICE_ICON;
  let out: number[];
  if (!on) out = new Array<number>(n * n).fill(0);
  else {
    small ??= Object.assign(document.createElement("canvas"), { width: n, height: n });
    const c = small.getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = "#000"; c.fillRect(0, 0, n, n);
    c.save(); c.translate(n / 2, n / 2);
    c.fillStyle = "#fff"; c.lineCap = "round"; c.lineJoin = "round";
    (SOLID[kind] ?? SOLID.text)(c);
    c.restore();
    const rgba = c.getImageData(0, 0, n, n).data;
    out = new Array<number>(n * n);
    for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  }
  solidDrawn.set(key, out);
  return out;
}

// The glance page's big clock: the time drawn large, as one picture
// (the glasses' own font has only one size).
let clockCanvas: HTMLCanvasElement | null = null;
export const CLOCK_W = 288, CLOCK_H = 144;
export function clockBytes(time: string, sub = ""): number[] {
  clockCanvas ??= Object.assign(document.createElement("canvas"), { width: CLOCK_W, height: CLOCK_H });
  const c = clockCanvas.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#000"; c.fillRect(0, 0, CLOCK_W, CLOCK_H);
  const [hm, ampm = ""] = time.split(" ");
  c.fillStyle = "#fff"; c.textBaseline = "alphabetic"; c.textAlign = "left";
  let size = 92;
  c.font = `bold ${size}px sans-serif`;
  while (c.measureText(hm).width > CLOCK_W - 52 && size > 40) { size -= 4; c.font = `bold ${size}px sans-serif`; }
  const w = c.measureText(hm).width;
  const x = Math.max(0, (CLOCK_W - w - 44) / 2);
  c.fillText(hm, x, 96);
  c.font = "bold 22px sans-serif"; c.fillStyle = "rgb(170,170,170)";
  c.fillText(ampm, x + w + 6, 96);
  if (sub) { c.font = "18px sans-serif"; c.textAlign = "center"; c.fillText(sub, CLOCK_W / 2, 132); }
  const rgba = c.getImageData(0, 0, CLOCK_W, CLOCK_H).data;
  const out = new Array<number>(CLOCK_W * CLOCK_H);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}
