// EDITH talks: answers are read out loud on the iPhone, so they come out of
// whatever the phone plays through, the AirPod when it's paired. The Even SDK
// has no sound of its own (the G2 has no speaker), but the plugin is a web
// page in the Even app, and a web page can talk.
//
//  - "phone": the iPhone's own voice (speechSynthesis). If it's missing, or
//    doesn't start within a few seconds, the Mac's voice is used instead.
//  - "mac":   the Mac mini's `say`, sent back as a sound file and played here.
//  - "off":   nothing is read.
//
// iOS lets a web page make sound only after a tap on that page, so the phone
// settings page has a "Test the voice" button; one tap unlocks both voices
// until the Even app closes the plugin.

export type VoiceMode = "off" | "phone" | "mac";
export const VOICE_MODES: VoiceMode[] = ["off", "phone", "mac"];
const START_WAIT_MS = 2500;        // the first time: how long the phone's voice gets to start
const KNOWN_GOOD_WAIT_MS = 1200;   // once it has worked, a start that takes longer has failed
const FAILED_MEMORY_MS = 10 * 60 * 1000;  // a phone voice that failed isn't waited for again for this long
const AFTER_CANCEL_MS = 60;        // iOS drops a speak() right after a cancel()

// Half a second of silence, so a tap can unlock the <audio> player.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

// Words as they should sound, not as they show on the glasses.
export function forSpeech(text: string): string {
  return String(text || "")
    .replace(/https?:\/\/\S+/g, "a link")
    .replace(/^[\s>*•\-–]+/gm, "")
    .replace(/[*_#`|]+/g, " ")
    .replace(/…/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

// The best English voice the phone has: a downloaded Premium or Enhanced one first.
export function pickVoice<V extends { name: string; lang: string; default?: boolean }>(voices: V[], want = ""): V | undefined {
  if (want) { const v = voices.find((x) => x.name === want); if (v) return v; }
  const en = voices.filter((v) => /^en[-_]US/i.test(v.lang));
  const pool = en.length ? en : voices.filter((v) => /^en/i.test(v.lang));
  return pool.find((v) => /premium/i.test(v.name)) || pool.find((v) => /enhanced/i.test(v.name))
    || pool.find((v) => /^(Ava|Samantha|Zoe|Evan|Nathan)\b/.test(v.name)) || pool.find((v) => v.default) || pool[0];
}

export type MacSpeak = (text: string) => Promise<string>; // base64 m4a

type Synth = Pick<SpeechSynthesis, "speak" | "cancel" | "getVoices" | "speaking" | "pending"> & Partial<Pick<SpeechSynthesis, "addEventListener">>;

export class Voice {
  private _mode: VoiceMode = "phone";
  private _voiceName = "";
  private _rate = 1;
  private player: HTMLAudioElement | null = null;
  private url = "";
  private gen = 0;
  private macSpeak: MacSpeak;
  private phoneFailedAt = 0;      // when the phone's voice last didn't start
  private phoneWorked = false;    // it has started at least once
  private cancelledAt = 0;
  private picked: SpeechSynthesisVoice | undefined | null = null;  // null = not picked yet
  private listening = false;
  private utterance: SpeechSynthesisUtterance | null = null;  // iOS forgets an utterance nobody holds on to
  private now: () => number;
  /** When the last answer started being heard (ms), 0 before. */
  startedAt = 0;
  constructor(macSpeak: MacSpeak, now: () => number = () => Date.now()) { this.macSpeak = macSpeak; this.now = now; }

  // A change of setting is a fresh start: the phone voice gets its full chance again.
  get mode() { return this._mode; }
  set mode(v: VoiceMode) { if (v !== this._mode) { this._mode = v; this.forget(); } }
  get voiceName() { return this._voiceName; }
  set voiceName(v: string) { if (v !== this._voiceName) { this._voiceName = v; this.forget(); } }
  get rate() { return this._rate; }
  set rate(v: number) { if (v !== this._rate) { this._rate = v; this.forget(); } }

  private forget() {
    this.phoneFailedAt = 0;
    this.phoneWorked = false;
    this.picked = null;
  }

  private synth(): Synth | null {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  }

  voices(): SpeechSynthesisVoice[] {
    return this.synth()?.getVoices() || [];
  }

  private voiceFor(s: Synth): SpeechSynthesisVoice | undefined {
    if (!this.listening && s.addEventListener) {
      this.listening = true;
      s.addEventListener("voiceschanged", () => { this.picked = null; });
    }
    if (this.picked === null) {
      // iOS hands out an empty list until its voices load, and may never say when they have: ask again next time.
      const voices = s.getVoices();
      if (!voices.length) return undefined;
      this.picked = pickVoice(voices, this._voiceName);
    }
    return this.picked;
  }

  private audio(): HTMLAudioElement {
    if (!this.player) {
      this.player = new Audio();
      this.player.setAttribute("playsinline", "");
    }
    return this.player;
  }

  // Call from a tap on the phone page: iOS then lets this page make sound.
  unlock() {
    this.forget();
    try {
      const s = this.synth();
      if (s) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; s.speak(u); }
    } catch { /* no phone voice */ }
    try {
      const a = this.audio();
      a.src = SILENCE;
      a.play().catch(() => {});
    } catch { /* no audio player */ }
  }

  stop() {
    this.gen++;
    try {
      const s = this.synth();
      // Cancelling with nothing to cancel still makes iOS drop the next speak().
      if (s && (s.speaking || s.pending)) { s.cancel(); this.cancelledAt = this.now(); }
    } catch { /* fine */ }
    if (this.player) { this.player.pause(); }
  }

  // Reads the words; resolves, once they can be heard, with which voice is speaking ("" if none could).
  async say(text: string): Promise<"phone" | "mac" | ""> {
    this.stop();
    const words = forSpeech(text);
    if (!words || this._mode === "off") return "";
    const gen = this.gen;
    const phoneDown = this.phoneFailedAt && this.now() - this.phoneFailedAt < FAILED_MEMORY_MS;
    if (this._mode === "phone" && !phoneDown) {
      const ok = await this.phone(words, gen);
      if (gen !== this.gen) return ok ? "phone" : "";
      if (ok) { this.phoneWorked = true; this.phoneFailedAt = 0; this.startedAt = this.now(); return "phone"; }
      this.phoneFailedAt = this.now();
    }
    if (gen !== this.gen) return "";
    if (await this.mac(words, gen)) { this.startedAt = this.now(); return "mac"; }
    return "";
  }

  private async phone(words: string, gen: number): Promise<boolean> {
    const s = this.synth();
    if (!s || typeof SpeechSynthesisUtterance === "undefined") return false;
    const since = this.now() - this.cancelledAt;
    if (this.cancelledAt && since < AFTER_CANCEL_MS) await new Promise((r) => setTimeout(r, AFTER_CANCEL_MS - since));
    if (gen !== this.gen) return false;
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(words);
      this.utterance = u;
      const v = this.voiceFor(s);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
      u.rate = this._rate;
      let started = false;
      const wait = this.phoneWorked ? KNOWN_GOOD_WAIT_MS : START_WAIT_MS;
      const timer = setTimeout(() => {
        if (started) return;
        try { s.cancel(); this.cancelledAt = this.now(); } catch { /* fine */ }
        resolve(false);
      }, wait);
      u.onstart = () => { started = true; clearTimeout(timer); resolve(true); };
      u.onerror = (e) => {
        clearTimeout(timer);
        // "interrupted"/"canceled" is EDITH stopping itself, not a failure.
        resolve(started || e.error === "interrupted" || e.error === "canceled");
      };
      u.onend = () => { if (this.utterance === u) this.utterance = null; };
      s.speak(u);
    });
  }

  private async mac(words: string, gen: number): Promise<boolean> {
    try {
      const b64 = await this.macSpeak(words);
      if (!b64 || gen !== this.gen) return false;
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = URL.createObjectURL(new Blob([bytes], { type: "audio/mp4" }));
      const a = this.audio();
      a.src = this.url;
      a.playbackRate = this._rate;
      await a.play();
      return true;
    } catch (err) {
      console.warn("EDITH voice:", err);
      return false;
    }
  }
}
