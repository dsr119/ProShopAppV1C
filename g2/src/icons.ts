// The hub's round app icons, drawn on a canvas in the phone's web view and
// sent to the glasses as raw 8-bit grey (one byte a pixel; the glasses turn
// it into their 16 greens). A page can hold at most 4 images of at most
// 288 x 144, so each image is half a row: two circles with their names.
import type { AppId, HubApp } from "./hub";

export const TILE_W = 288, TILE_H = 92;
const R = 27;                         // circle radius
const CY = 33;                        // circle centre, from the tile's top
const CX = [72, 216];                 // circle centres across the tile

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

/** Draws one tile (two circles); `selected` is 0, 1 or -1 for neither. */
export function drawTile(c: Ctx, apps: [HubApp, HubApp], selected: number): void {
  c.fillStyle = "#000";
  c.fillRect(0, 0, TILE_W, TILE_H);
  c.lineCap = "round"; c.lineJoin = "round";
  apps.forEach((a, i) => {
    const on = i === selected;
    const bright = on ? 255 : a.soon ? 55 : 105;
    c.save();
    c.translate(CX[i], CY);
    // The ring: thick and bright on the one a press opens.
    c.strokeStyle = grey(bright);
    c.lineWidth = on ? 4 : 2;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
    if (on) { c.lineWidth = 1; c.strokeStyle = grey(120); c.beginPath(); c.arc(0, 0, R + 5, 0, Math.PI * 2); c.stroke(); }
    // The icon.
    c.strokeStyle = grey(bright); c.fillStyle = grey(bright);
    c.lineWidth = 2;
    ICONS[a.id](c);
    // A count, like a phone's badge.
    if (a.badge) {
      c.fillStyle = "#000"; c.beginPath(); c.arc(R - 4, -R + 6, 10, 0, Math.PI * 2); c.fill();
      c.strokeStyle = grey(bright); c.lineWidth = 1.5; c.beginPath(); c.arc(R - 4, -R + 6, 9, 0, Math.PI * 2); c.stroke();
      c.fillStyle = grey(bright); c.font = "bold 12px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(a.badge.length > 2 ? "99" : a.badge, R - 4, -R + 7);
    }
    c.restore();
    // The name underneath.
    c.fillStyle = grey(on ? 255 : a.soon ? 70 : 125);
    c.font = `${on ? "bold " : ""}17px sans-serif`;
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.fillText(a.label, CX[i], TILE_H - 6);
  });
}

let canvas: HTMLCanvasElement | null = null;
const drawn = new Map<string, number[]>();   // a swipe back to a ring already drawn needs no new drawing

/** The tile as one byte of grey per pixel, row by row. `key` names the look, for reuse. */
export function tileBytes(apps: [HubApp, HubApp], selected: number, key = ""): number[] {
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
