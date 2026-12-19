import { isDeepStrictEqual } from "node:util";
import {
  citationSchema,
  draftSchema,
  type Draft,
  type Evidence,
  type ReportState,
} from "../contracts/report";

export const delayMs = 90_000;
export const timeoutMs = 180_000;
export const leaseMs = 30_000;
export const isTerminal = (state: ReportState) =>
  state === "ready" || state === "timed_out" || state === "failed";
export const nextAction = (state: ReportState) =>
  state === "ready" ? "read" : isTerminal(state) ? "retry" : "wait";

// A single, traceable example. These are the only permissible interpretations in
// this rehearsal. No frequency, compatibility, or relationship inference.
const prompts = {
  running_day: [
    "One example is too little to see a pattern, but running may give your week a rhythm you’d like to keep.",
    "Would you enjoy someone joining you, or would you rather meet afterward?",
  ],
  planning: [
    "In this example, deciding part of the plan ahead of time might help a date feel easier.",
    "Would two possible places and an agreed time make it easier to say yes?",
  ],
  travel_limit: [
    "Keeping the trip within your limit might leave more room for a relaxed first meeting.",
    "Would meeting halfway help a plan feel more manageable?",
  ],
  relationship_intent: [
    "It sounds as though knowing what someone is looking for could matter early on.",
    "How soon would you want to talk about what you each hope for?",
  ],
  availability: [
    "Making room for a date may be easier with a little notice.",
    "How far ahead would you like to make a plan?",
  ],
} as const;

export function reflection(evidence: Evidence[]): Draft {
  const [first] = evidence;
  if (!first)
    return {
      evidence: null,
      observation: "There isn’t enough detail here to draw a conclusion.",
      question: "Would you like to add an everyday example in your review?",
    };
  const source = citationSchema.parse(first);
  const [observation, question] = prompts[source.field];
  return { evidence: source, observation, question };
}

// A valid JSON shape alone cannot establish that the model preserved a day,
// number or subject. Reconstruct the only supported claim from fresh evidence.
export function validateDraft(
  raw: unknown,
  evidence: Evidence[],
): Draft | null {
  const result = draftSchema.safeParse(raw);
  return result.success && isDeepStrictEqual(result.data, reflection(evidence))
    ? result.data
    : null;
}
