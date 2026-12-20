import { isDeepStrictEqual } from "node:util";
import {
  citationSchema,
  draftSchema,
  type ReportSource,
  type Draft,
  type Evidence,
  type ReportState,
} from "../contracts/report";

import { writeSections } from "./report-sections";
export { projectReportEvidence } from "./report-sections";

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
  const quotes = citationSchema.array().parse(evidence);
  const sections = writeSections(
    quotes.filter((q): q is ReportSource => "fact_id" in q),
  );
  const [first] = quotes;
  if (!first)
    return {
      schema_version: 2,
      sections,
      evidence: null,
      observation: "There isn’t enough detail here to draw a conclusion.",
      question: "Would you like to add an everyday example in your review?",
    };
  const [observation, question] =
    first.field in prompts
      ? prompts[first.field as keyof typeof prompts]
      : [
          "This example might help you put words to what you want from a relationship.",
          "What would you like to keep or change about this example?",
        ];
  return {
    schema_version: 2,
    sections,
    evidence: first,
    observation,
    question,
  };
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

// The private editor has no live classifier. Accept a limited vocabulary about
// schedules, pace and activities, including words in the displayed draft.
// Unknown terms are rejected before any durable edit preview is created.
const observationWords = new Set(
  [
    ...Object.values(prompts).map(([observation]) => observation),
    reflection([]).observation,
    `a an and as at be before but by for from if in into of on or then there this to too up us when where with
    i i'm i'd i'll i’ve me my myself mine we we're our own one another someone people it it's is are have had can
    sometimes often usually always also not no never don't doesn't didn't isn't yes more less better enough quite just
    do feel feels want need enjoy love prefer like agree spend like having leave keep change think give take make
    comfortable relaxed different new quiet active simple clear first long short slow early late flexible firm spontaneous
    plan planning plans time day days date dates meeting meetings hours minutes schedule travel place places advance
    idea ideas answer reflection thought company commitment relationship conversation talk talking start end together alone
    morning mornings afternoon afternoons night nights evening evenings weekend weekends weekdays work weeknights
    monday tuesday wednesday thursday friday saturday sunday saturdays sundays
    run runs running walk walks walking hike hiking reading dinner coffee tea music going outside outdoors friends
    room made looking committed you're described opening asking question over drink help understood
    chose eat hadn’t planned two weeks after your you put replace rebuild help trying keep
    someone listens listening got back touch after spending marked non-smoking partner your schedule way
    limit availability essential settle you'll meet choosing may ease some the in length trip decide
    picked could booked table ahead enjoyed outing might you want unplanned turns share decisions you'd
    like make together still deciding how what trying myself keep would pace month followed follow
    hope shared matters ask work helps bring clearer planning words week each other date worth leave`,
  ]
    .join(" ")
    .toLowerCase()
    .replaceAll("’", "'")
    .match(/[a-z']+/g),
);

export function permittedObservation(text: string) {
  const lower = text.toLowerCase().replaceAll("’", "'");
  const words = lower.match(/[a-z']+/g);
  return (
    !!words &&
    /^[a-z' ,.!?\n-]+$/.test(lower) &&
    words.every((word) => observationWords.has(word))
  );
}
