// Mirror: a copy of each screen the glasses are sent, so the mirror page on the
// Mac mini (http://<mac>:8790/mirror, over Tailscale) can redraw it on Doug's
// computer. Off unless it's switched on in the phone settings.
//
// The glasses always come first: a copy is sent only after the glasses call
// has finished, at most one copy is on its way at a time, swipes that come in
// meanwhile fold into the next copy, and a copy that fails is simply dropped.
// The Mac keeps only the newest screen, in memory; nothing is written down.
//
// What the page can't know: a list's highlight moves on the glasses by
// itself, so the mirror only learns of it when the glasses report it, and text
// that scrolls inside its box is shown from the top.

export type BoxKind = "text" | "list" | "image";

export interface MirrorBox {
  id: number;
  name: string;
  kind: BoxKind;
  x: number; y: number; w: number; h: number;
  border: number; borderColor: number; radius: number; pad: number;
  capture: number;
  z?: number;
  content?: string;        // text
  textColor?: number;      // text, 0-4 (4 = brightest)
  items?: string[];        // list
  sel?: number;            // list: the highlighted item, as far as we know
  selBorder?: number;      // list: 1 = the highlight has a border
}

export interface MirrorShot {
  page: number;                              // goes up with every new page
  asleep: boolean;
  boxes: MirrorBox[];
  images: Record<string, string | null>;     // only the ones that changed: base64 grey, one byte a pixel
}

type Layout = {
  textObject?: Record<string, unknown>[];
  listObject?: Record<string, unknown>[];
  imageObject?: Record<string, unknown>[];
};

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function base(kind: BoxKind, o: Record<string, unknown>): MirrorBox {
  const b: MirrorBox = {
    id: num(o.containerID), name: String(o.containerName ?? ""), kind,
    x: num(o.xPosition), y: num(o.yPosition), w: num(o.width), h: num(o.height),
    border: num(o.borderWidth), borderColor: num(o.borderColor), radius: num(o.borderRadius), pad: num(o.paddingLength),
    capture: num(o.isEventCapture),
  };
  if (typeof o.zOrderIndex === "number") b.z = o.zOrderIndex;
  return b;
}

/** The boxes of a page, in the order the glasses draw them (later on top). */
export function boxesOf(layout: unknown): MirrorBox[] {
  const l = (layout ?? {}) as Layout;
  const out: MirrorBox[] = [];
  for (const o of l.imageObject ?? []) out.push(base("image", o));
  for (const o of l.textObject ?? []) {
    out.push({ ...base("text", o), content: String(o.content ?? ""), textColor: num(o.textColor, 4) });
  }
  for (const o of l.listObject ?? []) {
    const ic = (o.itemContainer ?? {}) as Record<string, unknown>;
    const items = Array.isArray(ic.itemName) ? ic.itemName.map(String) : [];
    out.push({ ...base("list", o), items, sel: 0, selBorder: num(ic.isItemSelectBorderEn, 1) });
  }
  return out;
}

/** Raw grey bytes (number[], Uint8Array, ArrayBuffer or already base64) as base64. */
export function imageBase64(data: unknown): string | null {
  if (typeof data === "string") return data;
  let bytes: Uint8Array;
  if (data instanceof Uint8Array) bytes = data;
  else if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
  else if (Array.isArray(data)) bytes = Uint8Array.from(data as number[]);
  else return null;
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

type Send = (shot: MirrorShot) => Promise<void>;

/** Keeps a picture of the glasses screen and sends it on when it changes. */
export class Mirror {
  on = false;
  page = 0;
  asleep = false;
  boxes: MirrorBox[] = [];
  images = new Map<number, string | null>();
  private dirty = new Set<number>();
  private busy = false;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private send: Send;
  private waitMs: number;

  constructor(send: Send, waitMs = 80) { this.send = send; this.waitMs = waitMs; }

  setOn(on: boolean) {
    if (this.on === on) return;
    this.on = on;
    if (on) { for (const id of this.images.keys()) this.dirty.add(id); this.kick(); }
    else this.send({ page: -1, asleep: false, boxes: [], images: {} }).catch(() => {});   // the page says "mirror off"
  }

  newPage(layout: unknown) {
    this.page++;
    this.boxes = boxesOf(layout);
    // A sleeping screen is one blank box that catches touches.
    this.asleep = this.boxes.length === 1 && this.boxes[0].kind === "text" && !String(this.boxes[0].content).trim();
    // A new page starts with empty pictures.
    this.images.clear();
    this.dirty.clear();
    this.kick();
  }

  text(id: number, content: unknown, textColor: unknown) {
    const b = this.boxes.find((x) => x.id === id && x.kind === "text");
    if (!b) return;
    if (typeof content === "string") b.content = content;
    if (typeof textColor === "number") b.textColor = textColor;
    this.kick();
  }

  image(id: number, data: unknown) {
    if (!this.boxes.some((x) => x.id === id && x.kind === "image")) return;
    this.images.set(id, imageBase64(data));
    this.dirty.add(id);
    this.kick();
  }

  select(id: number | undefined, index: number | undefined) {
    const b = this.boxes.find((x) => x.kind === "list" && (id === undefined || x.id === id));
    if (!b) return;
    const i = Math.max(0, Math.min((b.items?.length ?? 1) - 1, index ?? 0));   // index 0 arrives missing
    if (b.sel === i) return;
    b.sel = i;
    this.kick();
  }

  /** What the next copy carries: every box, and only the pictures that changed. */
  shot(): MirrorShot {
    const images: Record<string, string | null> = {};
    for (const id of this.dirty) images[id] = this.images.get(id) ?? null;
    return { page: this.page, asleep: this.asleep, boxes: this.boxes.map((b) => ({ ...b })), images };
  }

  private kick() {
    if (!this.on) return;
    if (this.busy) { this.again = true; return; }
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, this.waitMs);
  }

  private async flush() {
    if (!this.on) return;
    this.busy = true;
    const shot = this.shot();
    const sent = Object.keys(shot.images).map(Number);
    for (const id of sent) this.dirty.delete(id);
    try {
      await this.send(shot);
    } catch {
      // The Mac didn't take it: send those pictures again with the next copy.
      if (shot.page === this.page) for (const id of sent) if (this.images.has(id)) this.dirty.add(id);
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.kick(); }
    }
  }
}

type Bridgeish = {
  createStartUpPageContainer(x: unknown): Promise<unknown>;
  rebuildPageContainer(x: unknown): Promise<unknown>;
  textContainerUpgrade(x: unknown): Promise<unknown>;
  updateImageRawData(x: unknown): Promise<unknown>;
  onEvenHubEvent(cb: (ev: never) => void): unknown;
};

/**
 * The glasses bridge, with each screen also noted in the mirror. Every call
 * goes to the glasses exactly as before; the note is made once it's done.
 */
export function mirrored<T extends object>(bridge: T, mirror: Mirror): T {
  const b = bridge as unknown as Bridgeish;
  const wrap: Partial<Bridgeish> = {
    async createStartUpPageContainer(x) { const r = await b.createStartUpPageContainer(x); mirror.newPage(x); return r; },
    async rebuildPageContainer(x) { const r = await b.rebuildPageContainer(x); if (r !== false) mirror.newPage(x); return r; },
    async textContainerUpgrade(x) {
      const r = await b.textContainerUpgrade(x);
      const u = (x ?? {}) as Record<string, unknown>;
      if (r !== false) mirror.text(num(u.containerID), u.content, u.textColor);
      return r;
    },
    async updateImageRawData(x) {
      const r = await b.updateImageRawData(x);
      const u = (x ?? {}) as Record<string, unknown>;
      if (String(r) === "success") mirror.image(num(u.containerID), u.imageData);
      return r;
    },
    onEvenHubEvent(cb) {
      return b.onEvenHubEvent(((ev: { listEvent?: { containerID?: number; currentSelectItemIndex?: number } }) => {
        if (ev?.listEvent) mirror.select(ev.listEvent.containerID, ev.listEvent.currentSelectItemIndex);
        (cb as (e: unknown) => void)(ev);
      }) as never);
    },
  };
  return new Proxy(bridge, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && prop in wrap) return wrap[prop as keyof Bridgeish];
      const v = Reflect.get(target, prop, receiver);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
