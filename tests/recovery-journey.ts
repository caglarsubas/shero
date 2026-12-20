import { expect } from "@playwright/test";
import { pool } from "../packages/db/core";
import { apiFor } from "./helpers";
import { input } from "./services";

// Both runners use the same actor and the same sequence. The previously
// accepted answer is the only one that should exist through all five states.
export const voiceSteps = [
  [
    "voice-miss",
    "Discard the unsent draft. Tap Talk and Allow simulated voice. Choose Silence and Play answer. Verify the same question offers Try again and Type instead.",
  ],
  [
    "voice-type",
    "Try again, choose Silence and Play answer. Verify the second miss opens an empty text answer at the same question. Nothing should have been sent.",
  ],
  [
    "voice-partial",
    "Choose Talk again, then Time to meet and Show partial. Check that the caption “I can meet” is unsent and Finish is disabled.",
  ],
  [
    "voice-muted",
    "Mute. Confirm the caption remains available to edit and there is no active capture.",
  ],
  [
    "voice-draft",
    "Tap Type instead. Check the editable draft “I can meet”, the same saved answer and disabled Finish. Do not send it.",
  ],
] as const;
export type VoiceStep = (typeof voiceSteps)[number][0];

export async function checkVoiceStep(step: VoiceStep) {
  const a = apiFor("A");
  const { interview, setup } = await a.get("me/home");
  expect(setup.voice).toBe(true);
  const state = {
    "voice-miss": ["voice", "missed", 1],
    "voice-type": ["text", "missed", 2],
    "voice-partial": ["voice", "listening", 2],
    "voice-muted": ["voice", "muted", 2],
    "voice-draft": ["text", "idle", 2],
  } as const;
  const [mode, voice_state, misses] = state[step];
  expect(interview).toMatchObject({
    status: "active",
    mode,
    voice_state,
    misses,
    topic: "Making plans",
    last_answer: input,
    caption: null,
    skipped: [],
  });
  expect(
    interview?.progress.filter((item) => item.status === "answered"),
  ).toHaveLength(2);
  expect(!!interview?.capture_id).toBe(step === "voice-partial");
  const { rows } = await pool.query(
    "SELECT mode FROM turns WHERE member_id=$1 AND origin='answer'",
    [a.owner],
  );
  expect(rows).toEqual([{ mode: "text" }]);
}

export const reasonSteps = [
  [
    "reason-preview",
    "Open Review sharing choices. Preview relationship goal. Check the exact sentence, the possible shared reason and both actions above the browser toolbar without scrolling. No approval yet.",
  ],
  [
    "reason-cancel",
    "Cancel preview. Confirm the goal stays private and the preview remains available.",
  ],
  [
    "reason-approved",
    "Preview relationship goal again and choose Allow this wording. Verify Sharing approved. Only the approved sentence and Park are allowed. Search stays off.",
  ],
  [
    "reason-portrait",
    "Open Preview introduction. Check that Park and the approved portrait sentence appear, without the shared explanation, schedule, travel limit or reflection.",
  ],
  [
    "reason-private",
    "Close the preview. Choose Stop sharing goal. Verify Sharing stopped. Open Preview introduction again. Only Park remains, with no wording approved.",
  ],
  [
    "reason-withdrawn",
    "Close the preview and follow Check readiness. Reload. Verify a new confirmation is still needed and introductions are on hold.",
  ],
] as const;
export type ReasonStep = (typeof reasonSteps)[number][0];
export async function watchSharing() {
  const a = apiFor("A");
  const before = await a.get("me/profile/audience");
  const { settings } = await a.get("me/candidates");
  const dates = async () =>
    (await a.get("me/profile")).review.facts
      .map((f) => [f.fact_id, f.confirmed_at, f.source_expires_at])
      .sort(([a], [b]) => String(a).localeCompare(String(b)));
  const previous = await dates();
  const state = await a.get("me/report");
  return async (step: ReasonStep) => {
    const approved = step === "reason-approved" || step === "reason-portrait";
    const wording = approved
      ? ["I’m looking for a committed relationship"]
      : [];
    expect(await a.get("me/profile/portrait")).toEqual({
      photos: ["park"],
      wording,
    });
    const current = await a.get("me/profile/audience");
    expect(current.matching).toEqual(before.matching);
    expect(current.wording.map((item) => item.text)).toEqual(wording);
    expect((await a.get("me/candidates")).settings).toEqual(settings);
    expect(await dates()).toEqual(previous);
    expect(await a.get("me/report")).toEqual(state);
    expect(await a.get("me/home")).toMatchObject({
      search: "reconfirm",
      readiness_expires_at: null,
      introduction: { proposal: null },
      gate: { confirmation: { has_reason_wording: approved } },
    });
  };
}
