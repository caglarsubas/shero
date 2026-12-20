import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { speech } from "../packages/providers/voice";
import { advance, member, reset } from "./helpers";

beforeEach(async () => reset());
afterEach(() => vi.restoreAllMocks());

async function begin() {
  const a = await member("A", false);
  await a.post("me/consents", { voice: true });
  const first = await a.post("interviews", {});
  const call = (command: unknown, key?: string) =>
    a.post(`interviews/${first.id}/voice`, command, key);
  const opened = await call({
    action: "start",
    expected_interview_revision: first.revision,
  });
  const command = {
    capture_id: opened.capture_id,
    expected_interview_revision: opened.revision,
  };
  return { a, call, first, opened, command };
}

test("P0-01 callback checks both the capture and its phase revision before recognition", async () => {
  const { a, call, command, opened } = await begin();
  const provider = vi.spyOn(speech, "transcribe");
  const partial = { ...command, action: "partial", sample: "commitment" };
  await expect(
    call({ ...partial, expected_interview_revision: opened.revision - 1 }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect(provider).not.toHaveBeenCalled();
  expect(await call(partial)).toMatchObject({
    revision: opened.revision,
    caption: "I want a",
  });
  const next = await call({ ...command, action: "processing" });
  expect(next.voice_state).toBe("thinking");
  const final = { ...partial, action: "final" };
  await expect(call(final)).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect(provider).toHaveBeenCalledTimes(1);
  const id = crypto.randomUUID();
  const result = await call(
    { ...final, expected_interview_revision: next.revision },
    id,
  );
  expect(result.turn_count).toBe(1);
  expect(
    await call({ ...final, expected_interview_revision: next.revision }, id),
  ).toEqual(result);
  expect((await a.get("me/profile")).review.facts).toHaveLength(1);
  expect(provider).toHaveBeenCalledTimes(2);
});

test("P0-01 repeated processing and late partial cannot change revision or call speech again", async () => {
  const { a, call, opened } = await begin();
  const capture_id = opened.capture_id;
  const processing = { action: "processing", capture_id };
  const next = await call(processing);
  await expect(call(processing)).rejects.toMatchObject({
    code: "STALE_CAPTURE",
  });
  const provider = vi.spyOn(speech, "transcribe");
  await expect(
    call({ action: "partial", capture_id, sample: "yes" }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect(provider).not.toHaveBeenCalled();
  expect(await a.get("interviews")).toEqual(next);
});

test("P0-01 a recognizer exception closes the capture and preserves the question for typing", async () => {
  const { a, call, opened, first } = await begin();
  vi.spyOn(speech, "transcribe").mockImplementationOnce(() => {
    throw Error("UNAVAILABLE");
  });
  const final = {
    action: "final",
    sample: "commitment",
    capture_id: opened.capture_id,
  };
  expect(await call(final)).toMatchObject({
    mode: "text",
    voice_state: "disconnected",
    prompt: first.prompt,
    turn_count: 0,
    capture_id: null,
  });
  await expect(call(final)).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect((await a.get("me/profile")).review.facts).toEqual([]);
});

test("P0-01 an expired answer no longer supplies a spoken follow-up", async () => {
  const { a, call, opened } = await begin();
  expect(
    (
      await call({
        action: "final",
        capture_id: opened.capture_id,
        sample: "commitment",
      })
    ).prompt,
  ).toContain("mentioned commitment");
  await a.post(`interviews/${opened.id}/pause`, {});
  await advance(90 * 86400);
  const next = await a.post("interviews", {});
  expect(next.last_answer).toBeNull();
  expect(next.prompt).not.toContain("commitment");
  expect(next.topic).toBe("Your week");
});

test("P0-01 unsupported recognition fields close the stream without saving a caption", async () => {
  const { a, call, command, first } = await begin();
  const unsafe = {
    kind: "recognized",
    text: "I want a committed relationship.",
    upload: "unexpected",
  } as const;
  vi.spyOn(speech, "transcribe").mockReturnValueOnce(unsafe);
  expect(
    await call({ ...command, action: "partial", sample: "commitment" }),
  ).toMatchObject({
    caption: null,
    mode: "text",
    voice_state: "disconnected",
    prompt: first.prompt,
    capture_id: null,
    turn_count: 0,
  });
  expect((await a.get("me/profile")).review.facts).toEqual([]);
});

test("P0-01 stale text and interruption commands cannot close a replacement capture", async () => {
  const { a, call, command } = await begin();
  const next = await call({
    action: "start",
    expected_interview_revision: command.expected_interview_revision,
  });
  for (const action of ["text", "interrupt", "mute"]) {
    await expect(call({ ...command, action })).rejects.toMatchObject({
      code: "STALE_CAPTURE",
    });
    await expect(
      call({ ...command, action, expected_interview_revision: next.revision }),
    ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  }
  expect(await a.get("interviews")).toEqual(next);
});
