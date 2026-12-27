import { test } from "node:test";
import assert from "node:assert/strict";
import { forSpeech, pickVoice } from "../src/speak.ts";

test("forSpeech reads like a sentence", () => {
  assert.equal(forSpeech("- **3** to-dos…\n- https://x.test"), "3 to-dos. a link");
});

test("pickVoice prefers a Premium or Enhanced US voice, or the one chosen", () => {
  const vs = [
    { name: "Daniel", lang: "en-GB" }, { name: "Samantha", lang: "en-US", default: true },
    { name: "Ava (Enhanced)", lang: "en-US" }, { name: "Zoe (Premium)", lang: "en-US" },
  ];
  assert.equal(pickVoice(vs)?.name, "Zoe (Premium)");
  assert.equal(pickVoice(vs, "Daniel")?.name, "Daniel");
  assert.equal(pickVoice(vs.slice(0, 2))?.name, "Samantha");
  assert.equal(pickVoice([]), undefined);
});
