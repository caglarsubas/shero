// Server only. The engine classifies a single request. It cannot return
// content, arguments, destinations, identifiers or commands to the app.
import { z } from "zod";
import {
  ASK_CLASSIFICATION_MS,
  type AskInput,
  type AskResult,
} from "../contracts/ask";
import { resolveIntent, type Intent } from "./ask";
import { config } from "../db/config";

const routes = {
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
const labels = Object.keys(routes) as Label[];
const result = z.strictObject({
  intent: z.enum([...labels, "unknown"] as const),
});
const responseFormat = {
  type: "json_schema",
  json_schema: {
    name: "request_intent",
    strict: true,
    schema: {
      type: "object",
      required: ["intent"],
      additionalProperties: false,
      properties: { intent: { type: "string", enum: [...labels, "unknown"] } },
    },
  },
};
const instruction = [
  "Classify the current request in a local dating app. Return one JSON object containing only intent.",
  "The labels below describe tasks. Match equivalent wording, not just exact phrases.",
  ...labels.map((key) => `${key} = ${routes[key]}`),
  "Classify why two people were paired or whether they are compatible as introduction_reason. Starting a chat or choosing what to say first is conversation_starter. A temporary break from looking for a partner is pause_options. A question about others seeing a habit asks about that habit’s visibility.",
  "For an unrelated, unsafe or ambiguous request choose unknown. Never answer the request.",
].join("\n");

// Only allow common task words to leave the app. Never forward an unknown
// name, reference, number, URL, quote, contact detail or pasted evidence.
// Protected actions, safety and corrections do not depend on inference.
const vocabulary = new Set(
  `a able about active after again ahead already am an answered any anyone are area as
asking at availability available back be before begin break calmer can card check choice
choose chosen commitment commute compatible connect connected connection contacted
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

export type Routing = {
  router: NonNullable<AskResult["router"]>;
  goal: Intent;
  // Fixed application text for subsequent permission refreshes. Never model text.
  recheck_text?: string;
};
type Settings = { endpoint: URL; key: string; model: string };
function settings(): Settings | undefined {
  const env = process.env;
  if (
    !config.runtime ||
    (config.test
      ? env.SHERO_ASK_ENGINE !== "1"
      : ![undefined, "1"].includes(env.SHERO_ASK_ENGINE))
  )
    return;
  const base = env.LLM_PROVIDER_BASE_URL,
    key = env.LLM_PROVIDER_API_KEY,
    model = env.LLM_PROVIDER_MODEL;
  if (
    !base ||
    !key ||
    !model ||
    !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/v1\/?$/.test(base)
  )
    return;
  try {
    return {
      endpoint: new URL(`${base.replace(/\/$/, "")}/chat/completions`),
      key,
      model,
    };
  } catch {
    return;
  }
}
const hints: Record<Label, RegExp> = {
  running_visibility: /\b(running|runs?|runner|jogs?|jogger|jogging)\b/,
  relationship_visibility: /\b(relationship|commitment|intent)\b/,
  travel_visibility: /\b(travel|commute)\b/,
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

function permittedLabel(text: string, local: Intent): Label | undefined {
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
const completion = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.literal("stop"),
      message: z.object({
        content: z.string().max(128),
        tool_calls: z.null().optional(),
        function_call: z.null().optional(),
        refusal: z.null().optional(),
      }),
    }),
  ]),
});
async function classify(s: Settings, text: string, signal: AbortSignal) {
  const res = await fetch(s.endpoint, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${s.key}`,
    },
    body: JSON.stringify({
      model: s.model,
      temperature: 0,
      max_completion_tokens: 40,
      stream: false,
      response_format: responseFormat,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: text },
      ],
    }),
  });
  if (
    !res.ok ||
    Number(res.headers.get("content-length")) > 16384 ||
    !res.headers.get("content-type")?.includes("application/json")
  ) {
    await res.body?.cancel();
    return;
  }
  if (!res.body) return;
  const reader = res.body.getReader();
  const bytes = new Uint8Array(16384);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      return;
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  const parsed = completion.parse(
    JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset))),
  );
  return result.parse(JSON.parse(parsed.choices[0].message.content)).intent;
}

// Run only between transactions. Recheck membership and permissions afterwards.
// A grounded model match may expand read-only phrasing. Invalid output falls
// back to the original local result, including its refusal or clarification.
export async function routeWithEngine(
  input: AskInput,
  allowed: () => Promise<boolean>,
  disconnected?: AbortSignal,
): Promise<Routing | undefined> {
  if (input.refresh || input.context_ref) return;
  const s = settings();
  if (!s) return;
  const text = input.text.toLowerCase().trim();
  const local = resolveIntent(text);
  const label = permittedLabel(text, local);
  if (!label || disconnected?.aborted) return;
  // One attempt, including admission, model loading, queue wait and body.
  // Do not dispatch abandoned lookups or restart the clock on first byte.
  const deadline = AbortSignal.timeout(ASK_CLASSIFICATION_MS);
  const signal = disconnected
    ? AbortSignal.any([disconnected, deadline])
    : deadline;
  if (!(await allowed())) return;
  try {
    signal.throwIfAborted();
    const prediction = await classify(s, text, signal);
    signal.throwIfAborted();
    if (prediction === label) {
      const canonical = routes[label];
      return {
        router: "engine",
        goal: local.journey ? local : resolveIntent(canonical),
        ...(!local.journey && { recheck_text: canonical }),
      };
    }
  } catch {
    /* A provider failure must not echo its body, key or request. */
  }
  return { router: "fallback", goal: local };
}
