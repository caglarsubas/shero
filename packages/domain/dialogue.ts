import { isDeepStrictEqual } from "node:util";
import {
  dialogueReply,
  type DialogueRequest,
  type DialogueAdapter,
} from "../contracts/dialogue";
import type { Fact } from "../contracts/interview";
import { voicePrompts } from "../contracts/voice";
import { clarification, questions, type Topic } from "./interview";

function detail(prompt: string) {
  if (prompt === voicePrompts.running) return "running_day";
  if (prompt === voicePrompts.commitment) return "relationship_intent";
  return null;
}

function support(prompt: string, facts: Fact[]) {
  const field = detail(prompt);
  return facts.find(
    (f) => f.field === field && !f.private_only && !f.uncertain,
  );
}

// Stored prompt choices can outlive their source after a pause or removal.
// Recheck on every read, including replay, before displaying or speaking.
export function currentPrompt(topic: Topic, prompt: string, facts: Fact[]) {
  if (prompt === questions[topic]) return prompt;
  if (detail(prompt)) return support(prompt, facts) ? prompt : questions[topic];
  if (prompt === voicePrompts.family)
    return facts.some((f) =>
      ["marriage", "children", "exclusivity"].includes(f.field),
    )
      ? prompt
      : questions[topic];
  return facts.some(
    (f) =>
      f.uncertain &&
      /clarification/i.test(f.value) &&
      prompt === clarification(f.field),
  )
    ? prompt
    : questions[topic];
}

// The controller owns topic, timing, facts and every allowed question. Give
// the adapter only a choice of wording and an opaque reference to its basis.
export function choosePrompt(
  topic: Topic,
  prompt: string,
  facts: Fact[],
  adapter: DialogueAdapter,
) {
  const field = detail(prompt);
  const fallback = field ? questions[topic] : prompt;
  const input: DialogueRequest = {
    topic,
    allowed: [
      {
        action:
          fallback === questions[topic] || fallback === voicePrompts.family
            ? "ask"
            : "clarify",
        prompt: fallback,
      },
    ],
    evidence: [],
  };
  const source = support(prompt, facts);
  if (field && source) {
    input.allowed.push({ action: "reflect", prompt });
    input.evidence.push({
      field,
      source_turn_id: source.source_turn_id,
      evidence_span: source.evidence_span,
      source_revision: source.revision,
    });
  }
  try {
    // Keep a separate trusted copy. A provider cannot mutate its allowlist
    // or replace the source span used to validate a reflection.
    const result = dialogueReply.safeParse(
      adapter.propose(structuredClone(input)),
    );
    if (result.success) {
      const {
        action,
        prompt: proposed,
        topic: selected,
        candidates,
      } = result.data;
      if (
        selected === topic &&
        input.allowed.some(
          (a) => a.action === action && a.prompt === proposed,
        ) &&
        isDeepStrictEqual(
          candidates,
          action === "reflect" ? input.evidence : [],
        )
      )
        return proposed;
    }
  } catch {
    // A provider outage must not lose a valid answer or leak a response in logs.
  }
  return fallback;
}
