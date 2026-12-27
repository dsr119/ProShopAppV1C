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
const START_WAIT_MS = 2500;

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

export class Voice {
  mode: VoiceMode = "phone";
  voiceName = "";
  rate = 1;
  private player: HTMLAudioElement | null = null;
  private url = "";
  private gen = 0;
  private macSpeak: MacSpeak;
  constructor(macSpeak: MacSpeak) { this.macSpeak = macSpeak; }

  private synth(): SpeechSynthesis | null {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  }

  voices(): SpeechSynthesisVoice[] {
    return this.synth()?.getVoices() || [];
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
    try { this.synth()?.cancel(); } catch { /* fine */ }
    if (this.player) { this.player.pause(); }
  }

  // Reads the words; resolves with which voice spoke ("" if none could).
  async say(text: string): Promise<"phone" | "mac" | ""> {
    this.stop();
    const words = forSpeech(text);
    if (!words || this.mode === "off") return "";
    const gen = this.gen;
    if (this.mode === "phone" && (await this.phone(words))) return "phone";
    if (gen !== this.gen) return "";
    return (await this.mac(words, gen)) ? "mac" : "";
  }

  private phone(words: string): Promise<boolean> {
    const s = this.synth();
    if (!s || typeof SpeechSynthesisUtterance === "undefined") return Promise.resolve(false);
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(words);
      const v = pickVoice(s.getVoices(), this.voiceName);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
      u.rate = this.rate;
      let started = false;
      const timer = setTimeout(() => { if (!started) { s.cancel(); resolve(false); } }, START_WAIT_MS);
      u.onstart = () => { started = true; clearTimeout(timer); resolve(true); };
      u.onerror = (e) => {
        clearTimeout(timer);
        // "interrupted"/"canceled" is EDITH stopping itself, not a failure.
        resolve(started || e.error === "interrupted" || e.error === "canceled");
      };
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
      a.playbackRate = this.rate;
      await a.play();
      return true;
    } catch (err) {
      console.warn("EDITH voice:", err);
      return false;
    }
  }
}
