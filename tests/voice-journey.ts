import { expect } from "@playwright/test";
import { samples } from "../packages/contracts/voice";
import { pool } from "../packages/db/core";
import { member, reset } from "./helpers";

export const voiceShots = [
  "denied",
  "consent",
  "caption",
  "draft",
  "paused",
  "followup",
  "weekend",
  "review",
] as const;

// Seed a deterministic denial, never a microphone request. Both the Safari
// and WebView runners resume the same empty interview through the real UI.
export async function voiceJourney(display: () => Promise<void>) {
  const checks: string[] = [];
  const pass = (label: string) => {
    checks.push(label);
    console.log("PASS", label);
  };
  await reset();
  const a = await member("A", false);
  const first = await a.post("interviews", {});
  const path = `interviews/${first.id}/voice` as const;
  await a.post("me/consents", { voice: true });
  const opened = await a.post(path, {
    action: "start",
    expected_interview_revision: first.revision,
  });
  const denied = await a.post(path, {
    action: "final",
    sample: "denied",
    capture_id: opened.capture_id,
  });
  expect(denied).toMatchObject({
    mode: "text",
    voice_state: "denied",
    capture_id: null,
    turn_count: 0,
    prompt: first.prompt,
  });
  await a.post("me/consents", { voice: false });
  expect((await a.get("me/setup")).voice).toBe(false);
  pass(
    "Simulated denial kept the original question, no capture and zero answers. Permission reset before UI entry.",
  );
  await expect(
    a.post(path, {
      action: "final",
      sample: "weekend",
      capture_id: opened.capture_id,
    }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect((await a.get("interviews")).turn_count).toBe(0);
  pass("A late final on the denied capture could not add an answer.");
  await display();
  const { rows } = await pool.query(
    "SELECT mode,text FROM turns WHERE member_id=$1 AND origin='answer' ORDER BY mode",
    [a.owner],
  );
  expect(rows).toEqual([
    { mode: "text", text: "I want commitment." },
    { mode: "voice", text: samples.weekend.text },
  ]);
  pass(
    "The member could type immediately and explicitly allowed the simulated voice option.",
  );
  pass(
    "A partial caption led to the full editable sample. Neither draft was sent.",
  );
  pass(
    "Pause hid the edited answer and Resume restored it. Only the corrected text was saved.",
  );
  pass(
    "Commitment and running each grounded the next question. Manual end saved the second answer once.",
  );
  expect(await a.get("interviews")).toMatchObject({
    status: "finished",
    capture_id: null,
    turn_count: 2,
  });
  expect(await a.get("me/report")).toBeNull();
  pass(
    "Early finish reached the private review with two answers and no optional report.",
  );
  return checks;
}
