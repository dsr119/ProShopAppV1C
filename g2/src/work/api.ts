// Work Tickets' network: only the EDITH bridge on the Mac mini, with the
// glasses code, like the to-dos and texts. The Mac reads the helpdesk email
// (forwarded to a mailbox of its own) and builds the list; this app draws it.
//
// IU19 was promised: ticket text never goes to EDITH's agent or voice (no
// /app/ask, no talk/speak). Replies to tickets are off for now; if they come
// back, spoken words go to /app/listen with local: true (the Mac's own Whisper).
import { edithCall, type Edith } from "../api";
import { demoWork, isDemo } from "./demo";
import type { Ticket } from "./tickets";

export interface WorkList {
  connected: boolean;
  at?: string;
  stale?: boolean;
  problem?: string;
  mine: Ticket[];
  queue: Ticket[];
}

export async function loadWork(e: Edith, fresh = false): Promise<WorkList> {
  if (isDemo()) return demoWork(new Date());
  let out: WorkList;
  try {
    out = await edithCall<WorkList>(e, `/app/work${fresh ? "?fresh=1" : ""}`, undefined, 30000);
  } catch (err) {
    throw /No such app endpoint/.test((err as Error).message) ? new Error("update EDITH on the Mac") : err;
  }
  return { ...out, connected: !!out.connected, mine: out.mine || [], queue: out.queue || [] };
}

export async function checkOff(e: Edith, id: number, undo = false): Promise<void> {
  if (isDemo()) {
    // ?demo&checkfail: the Mac refuses, to see the roll-back.
    if (/[?&]checkfail\b/.test(location.search)) throw new Error("the Mac said no (demo)");
    return;
  }
  await edithCall(e, "/app/work/check", { id, undo });
}
