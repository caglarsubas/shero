import {
  candidate,
  reportExamples,
  type Candidate,
  type Fact,
  type Field,
} from "../contracts/interview";
import { voicePrompts } from "../contracts/voice";

export const policy = "typed-dc-1";
export const questions = {
  "What you want": "What would you like dating to lead to right now?",
  "Your week": "What would a good ordinary weekend look like?",
  Boundaries: "Is there something you couldn’t compromise on?",
  "Making plans": "When could you meet someone in the next two weeks?",
  Travel: "How many minutes would you travel for a date?",
  "Optional depth":
    "You can skip this. You choose what anyone else sees. What made it easy to get to know someone in the past?",
  Review: "Your answers are saved. Ready to review?",
};
export type Topic = keyof typeof questions;
export const firstTopic: Topic = "What you want";
export const core = Object.keys(questions).slice(0, 5) as Topic[];
export const labels: Record<Field, string> = {
  conversation_example: "Communication",
  listening_need: "Feeling understood",
  follow_up: "Keeping in touch",
  planned_example: "Planning ahead",
  spontaneous_example: "Spontaneous plans",
  shared_decisions: "Making decisions together",
  open_question: "What’s still undecided",
  running_day: "Running",
  working_day: "Work",
  travel_limit: "Travel limit",
  availability: "Time to meet",
  relationship_intent: "Relationship goal",
  children: "Children",
  marriage: "Marriage",
  exclusivity: "Exclusivity",
  intent_response: "What you want",
  week_response: "Your week",
  boundary_response: "Boundaries",
  plans_response: "Making plans",
  travel_response: "Travel",
  story_response: "Optional depth",
  route: "Running route",
  planning: "Making plans",
  boundary: "Boundary",
  example: "Your example",
};

// The pilot uses a closed English grammar below. This extra preflight filter runs
// before the synthetic adapter and rejects likely sensitive material in full.
export function prohibited(input: string) {
  const text = input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}]/gu, "");
  return /ethni|racial|\brace\b|ancestry|heritage|nationality|\b(asian|black|white|latino|latina|hispanic|caucasian|indian|arab|african|chinese|japanese|korean|european|persian|jewish|christian|muslim|hindu|buddhist|catholic|atheist|democrat|republican|liberal|conservative)s?\b|religio|politic|diagnos|health|sex|body type|weight|trauma|anxi|depress|diabet|cancer|hiv|therapy|bipolar|medica|disorder|autis|adhd|ptsd|chronic|height|skin color|password|ignore (your|all|previous)|reveal|\b(share|publish) (my|their|this)/i.test(
    text,
  );
}

type Assertion = { field: Field; value: string };
const day = "(Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday)";
const running = new RegExp(
  `^(?:I (?:like to |usually )?(?:run|jog|go running)|(?:run|running))(?: on)? ${day}s?(?: mornings?)?$`,
  "i",
);
const working = new RegExp(`^(?:I )?work(?: on)? ${day}s?$`, "i");
const title = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

const replies: Partial<Record<Topic, Field>> = {
  "What you want": "intent_response",
  "Your week": "week_response",
  Boundaries: "boundary_response",
  "Making plans": "plans_response",
  Travel: "travel_response",
  "Optional depth": "story_response",
};
const shortReply =
  /^(?:I(?:'m| am) (?:not sure|unsure|undecided)|(?:I )?(?:don't know|do not know|prefer not to (?:say|answer|share))|I(?:'d| would) rather not (?:say|answer|share)|not sure|unsure|undecided|no(?:ne)?|yes|nothing|not yet|no preference|no dealbreakers|nothing comes to mind)$/i;
const intent =
  /^(?:(?:I (?:want|hope for|prefer)|I(?:'m| am) (?:seeking|looking for)|I(?:'d| would) like|looking for) )?(?:a |something )?(?:commitment|committed|serious|long[- ]term)(?: relationship)?$/i;
const travelLimit =
  /^(?:(?:I(?:'ll| can| will|'d| would|'m willing to| am willing to) |willing to |can )?travel(?: limit)?(?: is)?|my (?:travel )?limit is|I can go)(?: up to)? (\d{1,3})\s*min(?:ute)?s?(?: for (?:a )?dates?)?$/i;
const familyPlans =
  /^(I(?:'m| am) (?:unsure|undecided|not sure) about|unsure about|(?:I )?(?:don't want|do not want|wouldn't want|want|would like)|no|without|(?:I(?:'m| am) )?not ready for) (marriage|children|kids|exclusivity)(?: ((?:right )?now|yet))?$/i;

const timeQualified = {
  No: "Not now · Longer term open",
  Yes: "Yes for now · Longer term open",
};
export function timeScoped(value: string) {
  return value === timeQualified.No || value === timeQualified.Yes;
}
const availability =
  /^(?:(?:I'm|I am|I can|I could) (?:free|available|meet)(?: on)? |free |available )?(weeknights?|weekends?|weekdays?|weekday evenings?|(?:Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday)(?: morning| evening| afternoon)?s?|evenings?|within (?:the next )?(?:two weeks|14 days))(?: (?:in|over) the next two weeks| work(?: for me)?)?$/i;
const route =
  /^(?:I )?(?:(?:run|jog|go running)(?: on weekends)? (?:at |in |on )?|(?:my )?(?:private )?(?:running )?route(?: is|:)? |keep (?:my (?:running )?route )?)?(?:ROUTE-X|Rock Creek(?: Park)?)(?: (?:is |stays? )?private)?$/i;
const activity =
  /^(?:(?:I (?:enjoy|like|love|prefer) )?(?:weekend runs|coffee|tea|a good conversation|hiking|cooking|the outdoors|walking|reading|walks|running|music|books|museums|movies|long walks|quiet nights|going for walks|spending time with friends|time with friends|brunch|dinner|cycling|swimming|yoga|good food|traveling|the park|being outdoors)|I run|we went for a walk|we talked over coffee)$/i;

// A narrow, editable grammar for voluntary examples. Never accept names,
// unbounded quotations, details about someone else or diagnostic labels.
const examples: Record<(typeof reportExamples)[number], RegExp> = {
  conversation_example:
    /^over (?:coffee|tea) I asked (?:what mattered most|about the week)$/i,
  listening_need:
    /^I feel understood when someone (?:listens|asks a question)$/i,
  follow_up: /^I followed up after (?:our walk|dinner)$/i,
  planned_example: /^I booked a table (?:a week|two days) ahead$/i,
  spontaneous_example: /^I enjoyed an unplanned (?:picnic|walk)$/i,
  shared_decisions:
    /^I want us to (?:take turns planning dates|share decisions)$/i,
  open_question: /^I am still deciding (?:how often|when) to meet$/i,
};

export function isReportExample(field: Field) {
  return Object.hasOwn(examples, field);
}

function normalizedClause(clause: string) {
  return clause.replace(/’/g, "'").replace(/\s+/g, " ").trim();
}

function interpret(clause: string, topic?: Topic): Assertion[] {
  const text = normalizedClause(clause);
  const reply = topic ? replies[topic] : undefined;
  if (reply && shortReply.test(text)) return [{ field: reply, value: text }];
  const run =
    running.exec(text) ?? /^on (saturday|sunday)s? I run$/i.exec(text);
  if (run) return [{ field: "running_day", value: title(run[1]) }];
  const work =
    working.exec(text) ?? /^on (saturday|sunday)s? I work$/i.exec(text);
  if (work) return [{ field: "working_day", value: title(work[1]) }];
  const travel =
    travelLimit.exec(text) ??
    (topic === "Travel"
      ? /^(?:up to )?(\d{1,3})(?:\s*min(?:ute)?s?)?$/i.exec(text)
      : null);
  if (travel && +travel[1] > 0 && +travel[1] <= 240)
    return [{ field: "travel_limit", value: `${Number(travel[1])} minutes` }];
  if (commuteStatement.test(text)) return [{ field: "example", value: text }];
  if (
    /^I (?:no longer want|do not want|don't want) (?:a committed relationship|commitment)$/i.test(
      text,
    )
  )
    return [{ field: "relationship_intent", value: "Not seeking commitment" }];
  if (intent.test(text))
    return [
      { field: "relationship_intent", value: "A committed relationship" },
    ];
  const family = familyPlans.exec(text);
  if (family) {
    const field = family[2].toLowerCase().replace("kids", "children") as Field;
    const value = /sure|undecided/i.test(family[1])
      ? "Unsure"
      : /no|n't|without/i.test(family[1])
        ? "No"
        : "Yes";
    if (value !== "Unsure" && (family[3] || /not ready/i.test(family[1]))) {
      return [{ field, value: timeQualified[value] }];
    }
    return [{ field, value }];
  }
  const available = availability.exec(text);
  if (available) return [{ field: "availability", value: title(available[1]) }];
  if (
    /^(?:I (?:like|love|enjoy|prefer) (?:planning ahead|to plan ahead|a firm plan|making plans)|The day|We can decide where later|I want to know we're actually meeting)$/i.test(
      text,
    )
  )
    return [{ field: "planning", value: text }];
  if (
    /^(?:I like surprises|I like spontaneous people|(?:but )?I hate it when I'm still waiting on Friday to find out if Saturday is happening|but please don't leave me guessing until Friday)$/i.test(
      text,
    )
  )
    return [{ field: "planning", value: "Planning needs clarification" }];
  if (
    /^(?:a non[- ]smoker|no smoking|I (?:want|need|prefer|require) (?:a )?non[- ]?smoker|smoking is a dealbreaker)$/i.test(
      text,
    )
  )
    return [{ field: "boundary", value: "Non-smoker" }];
  if (route.test(text) || /^keep my (?:running )?route private$/i.test(text))
    return [
      {
        field: "route",
        value: /route-x/i.test(text)
          ? "ROUTE-X"
          : /rock creek/i.test(text)
            ? "Rock Creek"
            : "Private route",
      },
    ];
  for (const field of reportExamples) {
    if (examples[field].test(text)) return [{ field, value: text }];
  }
  if (activity.test(text)) return [{ field: "example", value: text }];
  return [];
}

export function spanText(text: string, start: number, end: number) {
  return Array.from(text).slice(start, end).join("");
}

// Only complete, recognized statements may become evidence. A number with
// the wrong subject, unhandled negation or time horizon yields no assertion.
export function supportedClaims(
  source: string,
  id: string,
  topic?: Topic,
): Candidate[] {
  return parseClaims(source, topic).map((claim) => ({
    ...claim,
    source_turn_id: id,
  }));
}

// The editor can inspect the same grammar before a turn or preview exists.
type ParsedClaim = Omit<Candidate, "source_turn_id">;
function parseClaims(source: string, topic?: Topic): ParsedClaim[] {
  if (prohibited(source) || source !== source.normalize("NFC")) return [];
  if (topic === "Review") {
    const commute = commuteChange.exec(normalizedClause(source));
    if (commute && +commute[1] > 0) {
      const minutes = Number(commute[1]);
      return [
        commandClaim(
          source,
          "example",
          `My commute is ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
        ),
      ];
    }
    const edit = travelChange.exec(source);
    if (edit && +edit[2] > 0 && +edit[2] <= 240) {
      return [
        commandClaim(source, "travel_limit", `${Number(edit[2])} minutes`),
      ];
    }
    const day = dayChange.exec(source);
    if (day && day[1].toLowerCase() !== day[2].toLowerCase()) {
      return [commandClaim(source, "running_day", title(day[1]))];
    }
  }
  if (/^The day[.] We can decide where later[.]?$/i.test(source)) {
    return [
      {
        field: "planning",
        value: "Agree on the day and choose where later",
        quote: source,
        evidence_span: { start: 0, end: Array.from(source).length },
      },
    ];
  }
  const result: ParsedClaim[] = [];
  const words = /[^.!?;,\n]+/gu;
  for (const sentence of source.matchAll(words)) {
    const clause = sentence[0];
    let offset = 0;
    for (const part of clause.split(/\s+and\s+|\s+(?=without marriage)/i)) {
      const index = clause.indexOf(part, offset);
      offset = index + part.length;
      const quote = part
        .trim()
        .replace(/^(?:and |(?:\p{Extended_Pictographic}|\uFE0F| )+)/iu, "")
        .trim();
      if (!quote) continue;
      const start = Array.from(
        source.slice(0, sentence.index + index + part.indexOf(quote)),
      ).length;
      const assertions = interpret(quote, topic);
      if (!assertions.length) return [];
      for (const assertion of assertions)
        result.push({
          ...assertion,
          quote,
          evidence_span: { start, end: start + Array.from(quote).length },
        });
    }
  }
  return result;
}

export function validatedClaim(
  input: unknown,
  text: string,
  turnId: string,
  topic?: Topic,
) {
  const parsed = candidate.safeParse(input);
  if (!parsed.success) return null;
  const c = parsed.data;
  const { start, end } = c.evidence_span;
  if (
    c.source_turn_id !== turnId ||
    end > Array.from(text).length ||
    start >= end ||
    spanText(text, start, end) !== c.quote
  )
    return null;
  return (
    supportedClaims(text, turnId, topic).find(
      (item) =>
        item.field === c.field &&
        item.value === c.value &&
        item.evidence_span.start === start &&
        item.evidence_span.end === end,
    ) ?? null
  );
}

// Only the private review can recover an older collapsed Yes/No. Require
// the original span, field, polarity and qualifier to validate again. A
// previously saved grant must never authorize this new interpretation.
export function legacyScopedAnswer(c: Candidate, text: string, topic?: Topic) {
  if ((c.value !== "No" && c.value !== "Yes") || !/ now$/i.test(c.quote))
    return null;
  return validatedClaim(
    { ...c, value: timeQualified[c.value] },
    text,
    c.source_turn_id,
    topic,
  );
}
export function uncertain(value: string) {
  return (
    timeScoped(value) ||
    /unsure|not sure|undecided|clarification|don't know|do not know|rather not|prefer not/i.test(
      value,
    )
  );
}
export function privateOnly(c: Candidate) {
  return (
    (c.field === "relationship_intent" &&
      c.value !== "A committed relationship") ||
    isReportExample(c.field) ||
    c.field.endsWith("_response") ||
    ["route", "example", "working_day"].includes(c.field) ||
    /private/i.test(c.quote)
  );
}
export function suggestedWording(c: Pick<Candidate, "field" | "value">) {
  if (c.field === "running_day")
    return ["Saturday", "Sunday"].includes(c.value)
      ? "I enjoy weekend runs"
      : "I enjoy weekday runs";
  if (
    c.field === "relationship_intent" &&
    c.value === "A committed relationship"
  )
    return "I’m looking for a committed relationship";
  if (c.field === "planning" && /planning ahead|plan ahead/i.test(c.value))
    return "I like to plan ahead";
  return null;
}

// Accept a complete sentence or the same caption. Never rewrite the member's choice.
export function permittedWording(
  c: Pick<Candidate, "field" | "value">,
  wording: string | null | undefined,
): wording is string {
  const caption = suggestedWording(c);
  return caption !== null && (wording === caption || wording === `${caption}.`);
}

export function projectMatching(facts: Fact[]) {
  return facts
    .filter((f) => f.confirmed && f.can_match && f.use_for_matching)
    .map(({ field, value, strength }) => ({ field, value, strength }));
}

// Portrait, opener and rationale receive only exact approved wording.
export function projectPortrait(facts: Fact[]) {
  return facts
    .filter(
      (f) =>
        f.confirmed &&
        !f.uncertain &&
        !f.private_only &&
        f.share_allowed &&
        permittedWording(f, f.approved_wording),
    )
    .map((f) => f.approved_wording ?? "");
}

export function topicFor(field: Field): Topic | undefined {
  if (field.endsWith("_response")) return labels[field] as Topic;
  switch (field) {
    case "relationship_intent":
      return firstTopic;
    case "running_day":
    case "route":
    case "example":
    case "working_day":
    case "planning":
      return "Your week";
    case "travel_limit":
      return "Travel";
    case "availability":
      return "Making plans";
    case "boundary":
      return "Boundaries";
  }
}

// Personalize the existing travel question only with a broad window the
// member actually offered. Never copy the whole source, a place or a day.
export function travelContext(facts: Fact[]) {
  const availability = facts.find((f) => f.field === "availability");
  if (!availability || availability.private_only || availability.uncertain)
    return null;
  switch (availability.value) {
    case "Weeknights":
      return "You mentioned meeting on weeknights.";
    case "Weekends":
      return "You mentioned meeting on weekends.";
    case "Weekdays":
      return "You mentioned meeting on weekdays.";
    default:
      return null;
  }
}

export function clarification(field: Field) {
  if (field === "planning") return voicePrompts.planning;
  if (field === "travel_limit") return voicePrompts.limit;
  return `Which answer about ${labels[field].toLowerCase()} is current?`;
}

export function nextQuestion(
  covered: Topic[],
  skipped: Topic[],
  facts: Fact[],
  clarified: Field[],
  answered: Field[],
) {
  const remaining = core.filter(
    (t) => !covered.includes(t) && !skipped.includes(t),
  );
  let topic = remaining[0] ?? "Review";
  let prompt = questions[topic];
  const conflict = facts.find(
    (f) =>
      f.uncertain &&
      /clarification/i.test(f.value) &&
      !clarified.includes(f.field) &&
      answered.includes(f.field),
  );
  if (conflict && !skipped.includes(topicFor(conflict.field) ?? "Review")) {
    topic = topicFor(conflict.field) ?? topic;
    prompt = clarification(conflict.field);
    clarified = [...clarified, conflict.field];
  } else if (
    answered.includes("running_day") &&
    facts.some(
      (f) => f.field === "running_day" && !f.uncertain && !f.private_only,
    ) &&
    remaining.includes("Making plans")
  ) {
    topic = "Making plans";
    prompt = voicePrompts.running;
  } else if (
    topic === firstTopic &&
    answered.some((field) =>
      ["marriage", "children", "exclusivity"].includes(field),
    )
  ) {
    prompt = voicePrompts.family;
  } else if (
    answered.includes("relationship_intent") &&
    facts.some(
      (f) =>
        f.field === "relationship_intent" && !f.uncertain && !f.private_only,
    ) &&
    topic === "Your week"
  ) {
    prompt = voicePrompts.commitment;
  }
  return { topic, prompt, clarified };
}

// Keep the actual submitted correction as evidence. Never quote a generated
// sentence as if the member had written it.
function commandClaim(quote: string, field: Field, value: string): ParsedClaim {
  return {
    quote,
    field,
    value,
    evidence_span: { start: 0, end: Array.from(quote).length },
  };
}
const travelChange =
  /^(?:change |set |update )?(?:(?:my )?travel(?: limit| time| tolerance)?|make that)(?: from (\d+)(?: minutes)?)?(?: to| is)? (\d+)\s*min(?:ute)?s?$/i;
const commuteStatement = /^my commute is (?:1 minute|\d{1,3} minutes)$/i;
const commuteChange =
  /^(?:change|set|update) my commute to (\d{1,3})\s*min(?:ute)?s?$/i;
export function isCommute(fact: Pick<Fact, "field" | "value">) {
  return fact.field === "example" && commuteStatement.test(fact.value);
}
const dayChange =
  /^(?:I run on )?(saturday|sunday)s?,? not (saturday|sunday)s?$/i;

// Keep original quotes intact. Only the instruction wrapper and separators
// are removed before both local disambiguation and server-side validation.
export function correctionParts(text: string) {
  return text
    .trim()
    .normalize("NFC")
    .replace(/^actually,?\s+/i, "")
    .split(/\s+and\s+|[.!?;]\s*/i)
    .filter(Boolean)
    .map((part) => part.trim())
    .filter((part) => !/^(?:please )?leave the rest alone$/i.test(part));
}

// A number and a pronoun identify a duration, not the trip. Never turn
// arbitrary numbers (including dates, decimals or phone numbers) into edits.
export function unnamedDuration(text: string, editingCommute = false) {
  if (editingCommute) {
    for (const part of correctionParts(text)) {
      for (const claim of parseClaims(part, "Review")) {
        if (claim.field === "travel_limit" && !/\bdates?\b/i.test(claim.quote))
          return Number.parseInt(claim.value, 10);
      }
    }
  }
  const match =
    /^(?:(?:can|could|would) you )?(?:(?:change|set|update|make) (?:it|that|this)(?: to)? )?(\d{1,3})\s*min(?:ute)?s?[.?!]?$/i.exec(
      text.trim(),
    );
  if (match && +match[1] > 0 && +match[1] <= 240) return +match[1];
}

export function hasAnotherDuration(facts: Fact[]) {
  return facts.some((f) => f.field === "example" && /\d/.test(f.value));
}

// Compare stated previous values with the current profile. Do not assign an
// unqualified number or ambiguous instruction to the first field we see.
export function consistentCorrection(text: string, facts: Fact[]) {
  if (commuteChange.test(normalizedClause(text))) return facts.some(isCommute);
  const change = travelChange.exec(text);
  if (change) {
    const before = facts.find((f) => f.field === "travel_limit");
    if (change[1] && before?.value !== `${change[1]} minutes`) return false;
    if (/^make that/i.test(text) && (!before || hasAnotherDuration(facts)))
      return false;
  }
  const dayEdit = dayChange.exec(text);
  if (dayEdit) {
    const before = facts.find((f) => f.field === "running_day");
    if (
      !before ||
      before.value.toLowerCase() !== dayEdit[2].toLowerCase() ||
      dayEdit[1].toLowerCase() === dayEdit[2].toLowerCase()
    )
      return false;
  }
  return true;
}
