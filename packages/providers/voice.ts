import { z } from "zod";
import {
  type Sample,
  type EditSample,
  samples,
  edits,
} from "../contracts/voice";

// The speech adapter maps a pre-recorded synthetic clip ID to a scripted
// callback. It never accepts an uploaded file, arbitrary transcript or URL.
export const speechCallback = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("recognized"),
    text: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ kind: z.literal("missed") }),
  z.strictObject({ kind: z.literal("denied") }),
  z.strictObject({ kind: z.literal("disconnected") }),
]);
export interface SpeechRecognition {
  readonly version: string;
  transcribe(sample: Sample): z.infer<typeof speechCallback>;
  correction(sample: EditSample): string;
}
export const speech: SpeechRecognition = {
  version: "clip-events-v1",
  transcribe(sample: Sample) {
    if (sample === "denied") return { kind: "denied" };
    if (sample === "disconnect" || sample === "failure")
      return { kind: "disconnected" };
    const { text } = samples[sample];
    return text ? { kind: "recognized", text } : { kind: "missed" };
  },
  correction(sample: EditSample) {
    return z.string().trim().min(1).max(500).parse(edits[sample].text);
  },
};
