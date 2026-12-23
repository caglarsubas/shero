// Exact routing eligibility is shared by the server and the editable review.
// No provider, profile or request is consulted while reading or editing.
import { resolveIntent, type Intent } from "./ask";
export const routes = {
  running_visibility: "What would someone see about my running?",
  relationship_visibility: "Who can see my relationship goal?",
  travel_visibility: "Is my travel limit visible?",
  planning_visibility: "Is my planning visible?",
  interview_progress: "Where did I stop?",
  search_status: "When will I hear back?",
  introduction_reason: "Why this introduction?",
  conversation_starter: "Help me start a conversation.",
  date_draft: "Plan a date",
  quieter_venues: "Could we try quieter places?",
  pause_options: "Can I pause?",
  disclosure_history: "What have I already shared?",
} as const;
type Label = keyof typeof routes;
export const labels = Object.keys(routes) as Label[];
// Only allow common task words to leave the app. Never forward an unknown
// name, reference, number, URL, quote, contact detail or pasted evidence.
// Protected actions, safety and corrections do not depend on inference.
const vocabulary = new Set(
  `a able about active after again ahead already am an answered any anyone are area as
asking at availability available back be before begin break calmer can card check choice
choose chosen commitment compatible connect connected connection contacted
continue conversation could current currently date dating delivered detail details did
disclosed display do does draft due else end enjoy evening ever everyone exercise expect
expecting far fee fill find finish first fit folks for free friday from get getting give
go goal good ground has have hear hello help hide hint history hold how i ice icebreaker
idea in information intent intentions interested interview introduce introduced
introduction is it jog jogger jogging jogs keep know known knows last lead learn learns
leave left less like limit line long looking makes match matched me meet meeting mention
might monday more much my need neighborhood news next nice noisy of off on one only open
opener opening others our out pair paired pairing part partner pause paused people
person pick picked picking picks place places planning plans pm portrait potential
prefer preference previously profile progress public put question queue quiet quieter
reach reaching read reason recipients relationship reply restaurant resume return reveal
review run runner running runs saturday say search section see seeing seeking seen sees
shared sharing should show shown six someone something somewhere soon stage start
starter starters status still stop suggested suggestion sunday take taking talk talking
tell temporarily temporary that the they this through thursday time timing to together
travel try tuesday unfinished up upcoming update us useful venues view visibility
visible wait waiting want was we wednesday week weekend what when where which who why
will with word wording work would write wrote you`.split(/\s+/),
);

const hints: Record<Label, RegExp> = {
  running_visibility: /\b(running|runs?|runner|jogs?|jogger|jogging)\b/,
  relationship_visibility: /\b(relationship|commitment|intent)\b/,
  travel_visibility: /\btravel\b/,
  planning_visibility: /\b(planning|ahead)\b/,
  interview_progress: /\b(interview|question|unfinished|where|resume)\b/,
  search_status: /\b(search|news|update|waiting|hear|queue|wait|contacted)\b/,
  introduction_reason:
    /\b(introduction|introduce|compatible|match|matched|paired|pair|fit|chosen|picked)\b/,
  conversation_starter:
    /\b(conversation|starter|opener|icebreaker|talking|ice|start|begin)\b/,
  date_draft:
    /\b(date|meet|meeting|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/,
  quieter_venues: /\b(quiet|quieter|calmer|noisy)\b/,
  pause_options: /\b(pause|break|hold|temporarily)\b/,
  disclosure_history: /\b(history|already|disclosed|delivered|recipients)\b/,
};

export function permittedLabel(text: string, local: Intent): Label | undefined {
  if (local.journey === "J04" && (local.action !== "read" || !local.subject))
    return;
  if (local.journey === null && local.reason !== "unknown") return;
  if (
    !/^[a-z ]+[?.!]?$/i.test(text) ||
    text.length > 160 ||
    text
      .replace(/[?.!]$/, "")
      .split(/ +/)
      .some((w) => !vocabulary.has(w))
  )
    return;
  const hits = labels.filter((k) => hints[k].test(text));
  if (local.journey) {
    // A named time or purpose comes only from the existing local parser.
    return hits.find((k) => {
      const candidate = resolveIntent(routes[k]);
      return (
        candidate.journey === local.journey &&
        (candidate.journey !== "J04" ||
          (local.journey === "J04" && candidate.subject === local.subject))
      );
    });
  }
  if (
    hits.length !== 1 ||
    hits[0] === "date_draft" ||
    !/^(?:what|who|why|when|where|how|can|could|do|does|would|is|are|will|am|have|has|might)\b/.test(
      text,
    )
  )
    return;
  if (
    hits[0].endsWith("_visibility") &&
    !/\b(visible|sees?|show|shown|know|tell|public|others|profile|portrait|learn|reveal)\b/.test(
      text,
    )
  )
    return;
  return hits[0];
}
// These are UI states, not confidence estimates. Never repair a word or
// infer a member action from the transcript. Unknowns stay in the editor.
export function reviewKind(value: string) {
  const text = value.trim().toLowerCase().replaceAll("’", "'");
  const local = resolveIntent(text);
  if (
    (local.journey === null && local.reason === "private") ||
    /\b(?:routes?|roots?|address|postcode|street|road|intersection|landmark)\b/.test(
      text,
    )
  )
    return "private";
  if (
    /\b(?:no|invisible|not|never|cannot|dont|wont|cant|[a-z]+n't|stop|cancel|decline|without)\b/.test(
      text,
    )
  )
    return "unclear";
  if (
    (local.journey === "J04" && local.action !== "read") ||
    /^(?:please )?(?:change|edit|update|set|make|correct|adjust|allow|approve|save|delete|withdraw|remove)\b/.test(
      text,
    ) ||
    /\b\d+\s*(?:minutes?|mins?)\b/.test(text)
  )
    return "change";
  if (permittedLabel(text, local)?.endsWith("_visibility")) return "read";
  return local.journey ? "outside" : "unclear";
}
