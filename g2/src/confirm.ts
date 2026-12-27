// When the words Doug said go to EDITH: at once, or only after he's seen them.
//
// A plain question that changes nothing goes at once: "Do I have any
// appointments today?" can't do harm if it was misheard. Anything that might
// change something (book, text, mark done, order, a yes) keeps today's
// safety: hold-to-talk waits for a press, hands-free counts down 3 seconds
// that a double press stops. An answer to EDITH's own question is never sent
// at once, because it may be the yes to something.
//
// Pure, so the tests can try lots of phrases.

export const COUNTDOWN_S = 3;

const QUESTION = /^(?:what(?:'s|s| is| are)?|who(?:'s|s)?|when(?:'s|s)?|where(?:'s|s)?|which|how(?:'s|s)?|is|are|any|does|did|do (?:i|we|you|they))\b/i;

// Words that ask for a change, anywhere in the phrase.
const CHANGE = new RegExp(String.raw`\b(?:${[
  "book", "make", "add", "create", "change", "move", "resched\\w*", "cancel", "delete", "remove", "mark", "set",
  "send", "text", "email", "reply", "message", "put", "start", "finish", "close", "assign", "update", "undo",
  "schedule", "reserve", "drill(?! (?:sheet|press))", "plug", "log", "note", "save", "swap", "push", "switch", "rename", "clear",
  "remind", "invoice", "tell", "call", "buy", "pay", "order (?:a|some|more|me|him|her)", "go ahead", "yes", "yeah",
].join("|")})\b`, "i");

// Nouns that only read: "do I have any texts", "what emails came in", "what's on my to-do list".
const READS = /\b(?:any|my|new|unread|the)\s+(?:texts?|messages?|e-?mails?|calls?|orders?|invoices?|reminders?|notes?|schedule|to-?\s?dos?|to-?do list|list)\b|\b(?:texts?|messages?|e-?mails?|calls?)\s+(?:came|come|did i get|have i got|from)\b|\bwhat\s+(?:texts?|messages?|e-?mails?|orders?|invoices?|calls?)\b|\bon my (?:to-?\s?do )?list\b/gi;

// "how about you text Mike", "what about Friday at 5 for Mike": a question in form, a request in fact.
const SUGGESTION = /^(?:how|what) about\b|^(?:what|how) if\b|^is it ok(?:ay)? (?:if|to)\b|^do you (?:want|mind)\b/i;

// …but only a day or a shop after "what about" is the last question again: "What about tomorrow?"
const SAME_AGAIN = /^(?:how|what) about\s+(?:on |at |the )?(?:today|tomorrow|(?:(?:this|next) )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:this |next )?week(?:end)?|valley|south ?side)\W*$/i;

export type Plan = "now" | "press" | number;

/** "now", "press" (hold-to-talk waits for a press) or the seconds of a hands-free countdown. */
export function sendPlan(words: string, { answering = false, handsFree = false }: { answering?: boolean; handsFree?: boolean } = {}): Plan {
  const later: Plan = handsFree ? COUNTDOWN_S : "press";
  const said = String(words || "").trim().replace(/^[\s,.!?-]*(?:(?:um+|uh+|so|ok(?:ay)?|hey)\b)?[\s,.!?-]*/i, "");
  if (!said || answering) return later;
  if (SAME_AGAIN.test(said)) return "now";
  if (!QUESTION.test(said) || SUGGESTION.test(said)) return later;
  // Each sentence counts: "Is it done? Mark it done" asks for a change.
  const readOnly = said.replace(READS, " reading ");
  if (CHANGE.test(readOnly)) return later;
  return "now";
}
