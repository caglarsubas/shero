import type { Interview } from "../contracts/interview";
import type { VoiceState } from "../contracts/voice";

export type ClockRecord = {
  status: Interview["status"];
  mode: Interview["mode"];
  active_ms: string;
  voice_ms: string;
  voice_state: VoiceState;
  extension_start_ms: string | null;
  touched_at: Date;
  started_at: Date;
  finished_at: Date | null;
  extended: boolean;
};

export const coreVoiceMs = 480_000;
export const extraVoiceMs = 300_000;

// Count active voice time separately from ordinary typing. A transition always
// banks elapsed time under the previous state before starting the next clock.
export function timing(row: ClockRecord, now: Date) {
  const stopped =
    row.status !== "active" ||
    (row.mode === "voice" &&
      ["thinking", "muted", "missed", "interrupted"].includes(row.voice_state));
  const delta = stopped
    ? 0
    : Math.max(0, now.getTime() - row.touched_at.getTime());
  const active = Number(row.active_ms) + delta;
  const voice = Number(row.voice_ms) + (row.mode === "voice" ? delta : 0);
  const limit = row.extended
    ? Number(row.extension_start_ms ?? 0) + extraVoiceMs
    : coreVoiceMs;
  return {
    active,
    running: !stopped,
    voice,
    remaining: Math.max(0, limit - voice),
    due: voice >= limit,
    elapsed: Math.max(
      0,
      (row.finished_at ?? now).getTime() - row.started_at.getTime(),
    ),
  };
}

export function recovery(state: VoiceState, misses: number) {
  switch (state) {
    case "denied":
      return "Microphone access was denied. You can type your answer here.";
    case "disconnected":
      return "Voice disconnected. Your last saved answer is safe. Continue by typing.";
    case "muted":
      return "Muted. Your answer hasn’t been submitted.";
    case "interrupted":
      return "Stopped. You can type or try voice again.";
    case "missed":
      return misses >= 2
        ? "I missed that again. Type your answer here, or choose voice when you’re ready."
        : "I missed that. Try again or type your answer.";
    default:
      return null;
  }
}

// Score synthetic, already-consented fixture pairs only. Counts contain no
// transcript, member identifier, audio or inferred speaker identity.
export function scoreSpeech(reference: string, observed: string) {
  const words = (phrase: string) =>
    phrase
      .toLowerCase()
      .replaceAll("’", "'")
      .match(/[a-z0-9']+/g) ?? [];
  const expected = words(reference);
  const received = words(observed);
  let distance = Array.from(
    { length: received.length + 1 },
    (_, index) => index,
  );
  for (let i = 0; i < expected.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < received.length; j++)
      next.push(
        Math.min(
          distance[j + 1] + 1,
          next[j] + 1,
          distance[j] + Number(expected[i] !== received[j]),
        ),
      );
    distance = next;
  }
  function mismatch(slot: RegExp) {
    const selected = (list: string[]) =>
      list.filter((word) => slot.test(word)).join(" ");
    return Number(selected(expected) !== selected(received));
  }
  const errors = distance[received.length];
  return {
    words: expected.length,
    errors,
    word_error_rate: expected.length ? errors / expected.length : null,
    weekday: mismatch(/^(?:mon|tues|wednes|thurs|fri|satur|sun)days?$/),
    number: mismatch(/^\d+$/),
    unit: mismatch(/^(?:minutes?|hours?|days?|weeks?|years?)$/),
    negation: mismatch(/^(?:not|no|never|without|.*n't)$/),
    speaker: mismatch(/^(?:i|my|we|our|they|their|he|she|you)$/),
    intent: mismatch(
      /^(?:want|prefer|commitment|committed|marriage|casual|children|exclusivity|travel|commute|work|run)$/,
    ),
  };
}
