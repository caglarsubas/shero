import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { scriptedDialogue } from "../packages/providers/dialogue";
import {
  synthesizePrompt,
  scriptedSynthesis,
} from "../packages/providers/synthesis";
import { promptClip, voicePrompts } from "../packages/contracts/voice";
import { questions } from "../packages/domain/interview";
import { member, reset, advance } from "./helpers";

beforeEach(async () => reset());
afterEach(() => vi.restoreAllMocks());

async function open() {
  const a = await member("A", true);
  const first = await a.post("interviews", {});
  const path = `interviews/${first.id}`;
  const turn = (text: string) =>
    a.post(`${path}/turns`, {
      text,
      client_turn_id: crypto.randomUUID(),
      mode: "text",
    });
  const voice = (input: unknown) => a.post(`${path}/voice`, input);
  return { a, first, path, turn, voice };
}

test("P0-01 the language adapter sees one supported reference, never a mixed answer or private values", async () => {
  const { a, turn } = await open();
  const model = vi.spyOn(scriptedDialogue, "propose");
  const next = await turn(
    "I want commitment. ROUTE-X. I run Saturday. I want children. I can travel 30 minutes.",
  );
  const source = (await a.get("me/profile")).review.facts.find(
    (f) => f.field === "running_day",
  );
  expect(next.prompt).toBe(voicePrompts.running);
  expect(model).toHaveBeenCalledTimes(1);
  const input = model.mock.calls[0][0];
  expect(input).toEqual({
    topic: "Making plans",
    allowed: [
      { action: "ask", prompt: questions["Making plans"] },
      { action: "reflect", prompt: voicePrompts.running },
    ],
    evidence: [
      {
        field: "running_day",
        source_turn_id: source?.source_turn_id,
        source_revision: source?.revision,
        evidence_span: source?.evidence_span,
      },
    ],
  });
  expect(JSON.stringify(input)).not.toMatch(
    /Saturday|ROUTE-X|children|travel|30 minutes|commitment/i,
  );
});

test("P0-01 partials, provider stalls, and an answer crossing the voice limit never prompt the language adapter", async () => {
  const { a, voice, first } = await open();
  const model = vi.spyOn(scriptedDialogue, "propose");
  await a.post("me/consents", { voice: true });
  const { capture_id } = await voice({
    action: "start",
    expected_interview_revision: first.revision,
  });
  await voice({ action: "partial", capture_id, sample: "commitment" });
  await advance(480);
  await voice({ action: "processing", capture_id });
  const next = await voice({
    action: "final",
    capture_id,
    sample: "commitment",
  });
  expect(next).toMatchObject({
    topic: "Review",
    prompt: questions.Review,
    turn_count: 1,
  });
  expect(model).not.toHaveBeenCalled();
});

test.each([
  "missing",
  "extra",
  "topic",
  "action",
  "question",
  "source",
  "revision",
  "offset",
  "exception",
  "mutation",
])(
  "P0-01 reject %s dialogue output and keep the original review",
  async (fault) => {
    const { a, turn, path } = await open();
    vi.spyOn(scriptedDialogue, "propose").mockImplementationOnce((input) => {
      const reply = {
        topic: input.topic,
        action: "reflect",
        prompt: voicePrompts.commitment,
        candidates: input.evidence,
      };
      switch (fault) {
        case "missing":
          return { ...reply, candidates: [] };
        case "extra":
          return { ...reply, share_allowed: true };
        case "topic":
          return { ...reply, topic: "Optional depth" };
        case "action":
          return { ...reply, action: "approve" };
        case "question":
          return {
            ...reply,
            prompt: "What is your name? What is your address?",
          };
        case "source":
          return {
            ...reply,
            candidates: [
              { ...input.evidence[0], source_turn_id: crypto.randomUUID() },
            ],
          };
        case "offset":
          input.evidence[0].evidence_span.start++;
          return reply;
        case "revision":
          input.evidence[0].source_revision++;
          return reply;
        case "mutation":
          input.allowed[1].prompt = "Can I have your number?";
          return { ...reply, prompt: input.allowed[1].prompt };
        default:
          throw Error("UNAVAILABLE");
      }
    });
    const next = await turn("I want commitment.");
    expect(next).toMatchObject({
      topic: "Your week",
      prompt: questions["Your week"],
      turn_count: 1,
    });
    const { review } = await a.post(`${path}/finish`, {
      request_private_report: false,
      expected_interview_revision: next.revision,
    });
    expect(review.facts).toMatchObject([
      {
        field: "relationship_intent",
        quote: "I want commitment",
        confirmed: false,
        share_allowed: false,
        use_for_matching: false,
      },
    ]);
    expect(review.facts[0].evidence_span.start).toBe(0);
  },
);

test("P0-01 speech synthesis cannot substitute a different clip, send private text or block reading", () => {
  const render = vi.spyOn(scriptedSynthesis, "render");
  expect(synthesizePrompt("ROUTE-X.")).toBeNull();
  expect(render).not.toHaveBeenCalled();
  const prompt = questions.Travel;
  render.mockReturnValueOnce(promptClip(questions.Boundaries));
  expect(synthesizePrompt(prompt)).toBeNull();
  render.mockImplementationOnce(() => {
    throw Error("OFFLINE");
  });
  expect(synthesizePrompt(prompt)).toBeNull();
  expect(synthesizePrompt(prompt)).toBe(promptClip(prompt));
});
