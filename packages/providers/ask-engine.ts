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

import { routes, labels, permittedLabel } from "./ask-scope";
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
