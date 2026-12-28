// One painter in front of the glasses bridge.
//
// The G2 takes one call at a time, and the number of calls is what costs
// (a page ~165 ms, a text ~83 ms, a picture ~100-250 ms), not their size. So
// every screen change goes through here:
//
//   - one call in flight at a time;
//   - what's waiting is kept as: a page, the newest text for each box, the
//     newest picture for each image box. They go out in that order;
//   - a new page drops everything waiting before it (it's about to be
//     covered anyway). Dropped texts and pages resolve true, a dropped picture
//     resolves "superseded" (never "success", so nobody records it as shown);
//   - a newer text for the same box replaces the waiting one (both callers get
//     the answer of the one that was sent; a colour set by the older one is
//     kept when the newer sets none);
//   - a page the glasses refuse is tried once more, then a warning.
//
// It also tells the app when a page it asked for is really on the glasses
// (committed), so a press can't act on a page that's still on its way.
// Everything else (start-up page, storage, audio, IMU, location) passes
// straight through.

export type PaintKind = "page" | "text" | "image";

export interface PaintStats {
  calls: number;
  ms: number;
  pages: number;
  texts: number;
  images: number;
  dropped: number;
}

type Raw = {
  rebuildPageContainer(x: unknown): Promise<unknown>;
  textContainerUpgrade(x: unknown): Promise<unknown>;
  updateImageRawData(x: unknown): Promise<unknown>;
};

interface Job {
  kind: PaintKind;
  arg: Record<string, unknown>;
  waiters: ((v: unknown) => void)[];
  gen: number;           // the page generation this job belongs to
}

export interface PainterOptions {
  now?: () => number;
  warn?: (msg: string, detail?: unknown) => void;
  /** How long a call may go unanswered before the next one goes. */
  timeoutMs?: number;
  /** A page (or step) asked for is on the glasses now. */
  onCommit?: (gen: number) => void;
}

const idOf = (x: Record<string, unknown>) => Number(x.containerID ?? -1);

export class Painter {
  readonly stats: PaintStats = { calls: 0, ms: 0, pages: 0, texts: 0, images: 0, dropped: 0 };
  private page: Job | null = null;
  private texts = new Map<number, Job>();
  private images = new Map<number, Job>();
  private busy = false;
  private idleWaiters: (() => void)[] = [];
  /** Goes up with every page asked for. */
  gen = 0;
  /** The newest page that's really on the glasses. */
  committed = 0;
  private now: () => number;
  private warn: (msg: string, detail?: unknown) => void;
  private onCommit?: (gen: number) => void;

  private raw: Raw;
  private timeoutMs: number;

  constructor(raw: Raw, opts: PainterOptions = {}) {
    this.raw = raw;
    this.timeoutMs = opts.timeoutMs ?? 4000;
    this.now = opts.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
    this.warn = opts.warn ?? ((m, d) => console.warn(m, d));
    this.onCommit = opts.onCommit;
  }

  /** True when the newest page asked for is on the glasses and nothing is waiting. */
  settled(): boolean {
    return !this.busy && !this.page && !this.texts.size && !this.images.size;
  }

  /** The newest page asked for is on the glasses. */
  pageOn(): boolean {
    return this.committed === this.gen;
  }

  /** Resolves once nothing is in flight or waiting. */
  idle(): Promise<void> {
    if (this.settled()) return Promise.resolve();
    return new Promise((r) => this.idleWaiters.push(r));
  }

  rebuild(arg: unknown): Promise<unknown> {
    const gen = ++this.gen;
    // Everything waiting is about to be covered.
    if (this.page) { this.page.waiters.forEach((w) => w(true)); this.stats.dropped++; }
    for (const j of this.texts.values()) { j.waiters.forEach((w) => w(true)); this.stats.dropped++; }
    for (const j of this.images.values()) { j.waiters.forEach((w) => w("superseded")); this.stats.dropped++; }
    this.texts.clear();
    this.images.clear();
    return new Promise((resolve) => {
      this.page = { kind: "page", arg: arg as Record<string, unknown>, waiters: [resolve], gen };
      this.pump();
    });
  }

  text(arg: unknown): Promise<unknown> {
    const x = arg as Record<string, unknown>;
    const id = idOf(x);
    return new Promise((resolve) => {
      const old = this.texts.get(id);
      if (old) {
        const merged = { ...x };
        if (merged.textColor === undefined && old.arg.textColor !== undefined) merged.textColor = old.arg.textColor;
        old.arg = merged;
        old.waiters.push(resolve);
      } else {
        this.texts.set(id, { kind: "text", arg: x, waiters: [resolve], gen: this.gen });
      }
      this.pump();
    });
  }

  image(arg: unknown): Promise<unknown> {
    const x = arg as Record<string, unknown>;
    const id = idOf(x);
    return new Promise((resolve) => {
      const old = this.images.get(id);
      if (old) {
        old.waiters.forEach((w) => w("superseded"));
        this.stats.dropped++;
      }
      this.images.set(id, { kind: "image", arg: x, waiters: [resolve], gen: this.gen });
      this.pump();
    });
  }

  private take(): Job | null {
    if (this.page) { const j = this.page; this.page = null; return j; }
    const t = this.texts.entries().next();
    if (!t.done) { this.texts.delete(t.value[0]); return t.value[1]; }
    const i = this.images.entries().next();
    if (!i.done) { this.images.delete(i.value[0]); return i.value[1]; }
    return null;
  }

  private async pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let job = this.take(); job; job = this.take()) {
        let r: unknown;
        try {
          r = await this.call(job);
          if (job.kind === "page" && r === false) {
            r = await this.call(job);
            if (r === false) this.warn("The glasses refused a page", job.arg);
          }
        } catch (err) {
          this.warn(`Glasses ${job.kind} call failed`, err);
          r = job.kind === "image" ? "sendFailed" : false;
        }
        if (job.kind === "page" && r !== false) this.commit(job.gen);
        job.waiters.forEach((w) => w(r));
      }
    } finally {
      this.busy = false;
      if (this.settled()) { const ws = this.idleWaiters; this.idleWaiters = []; ws.forEach((w) => w()); }
    }
  }

  private commit(gen: number) {
    if (gen <= this.committed) return;
    this.committed = gen;
    this.onCommit?.(gen);
  }

  private send(job: Job): Promise<unknown> {
    if (job.kind === "page") { this.stats.pages++; return this.raw.rebuildPageContainer(job.arg); }
    if (job.kind === "text") { this.stats.texts++; return this.raw.textContainerUpgrade(job.arg); }
    this.stats.images++;
    return this.raw.updateImageRawData(job.arg);
  }

  // An answer that never comes mustn't freeze every screen after it.
  private async call(job: Job): Promise<unknown> {
    const t0 = this.now();
    this.stats.calls++;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const answer = this.send(job);
      const lost = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("no answer from the glasses")), this.timeoutMs); });
      // A page that answers late is on the glasses after all, if nothing was drawn since.
      if (job.kind === "page") answer.then((r) => { if (r !== false && job.gen === this.gen) this.commit(job.gen); }, () => {});
      else answer.catch(() => {});
      return await Promise.race([answer, lost]);
    } finally {
      clearTimeout(timer);
      this.stats.ms += this.now() - t0;
    }
  }
}

/**
 * The bridge with its three drawing calls going through one Painter. Wrap
 * order: painted(mirrored(raw, mirror)), so the mirror sees only what was sent.
 */
export function painted<T extends object>(bridge: T, opts: PainterOptions = {}): { bridge: T; painter: Painter } {
  const b = bridge as unknown as Raw;
  const painter = new Painter({
    rebuildPageContainer: (x) => b.rebuildPageContainer(x),
    textContainerUpgrade: (x) => b.textContainerUpgrade(x),
    updateImageRawData: (x) => b.updateImageRawData(x),
  }, opts);
  const wrap: Record<string, unknown> = {
    rebuildPageContainer: (x: unknown) => painter.rebuild(x),
    textContainerUpgrade: (x: unknown) => painter.text(x),
    updateImageRawData: (x: unknown) => painter.image(x),
  };
  const proxy = new Proxy(bridge, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && prop in wrap) return wrap[prop];
      const v = Reflect.get(target, prop, receiver);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return { bridge: proxy, painter };
}
