import { randomUUID } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { readFile } from "node:fs/promises";
import {
  sampleClip,
  promptClip,
  samples,
  edits,
  voicePrompts,
  type Sample,
  type EditSample,
} from "../packages/contracts/voice";
import { speech } from "../packages/providers/voice";
import { scoreSpeech } from "../packages/domain/voice";
import { pool } from "../packages/db/core";
import { advance, member, reset } from "./helpers";

beforeEach(async () => reset());
async function begin(actor = "A") {
  const api = await member(actor, false);
  const interview = await api.post("interviews", {});
  const path = `interviews/${interview.id}`;
  const voice = (payload: unknown, key?: string) =>
    api.post(`${path}/voice`, payload, key);
  const read = () => api.get(path);
  const capture = async () =>
    voice({
      action: "start",
      expected_interview_revision: (await read()).revision,
    });
  const type = (input: Record<string, unknown>) =>
    api.post(`${path}/turns`, {
      mode: "text",
      client_turn_id: randomUUID(),
      ...input,
    });
  return { api, interview, path, voice, read, capture, type };
}

test("MK-05 CR-04 M2-01 switching after a missed capture rejects late partials and finals and accepts one typed turn", async () => {
  const { api, voice, capture, type, read } = await begin();
  await api.post("me/consents", { voice: true });
  const { capture_id } = await capture();
  expect(capture_id).toBeTruthy();
  expect(
    await voice({ action: "final", sample: "noise", capture_id }),
  ).toMatchObject({ misses: 1, last_answer: null, mode: "voice" });
  await voice({ action: "text" });
  const typed = await type({ text: "I want commitment." });
  for (const action of ["partial", "final"])
    await expect(
      voice({ action, sample: "yes", capture_id }),
    ).rejects.toMatchObject({ status: 409 });
  expect((await read()).revision).toBe(typed.revision);
  expect(
    (await pool.query("select id from turns where member_id=$1", [api.owner]))
      .rowCount,
  ).toBe(1);
});

test("M2-01 CR-03 quiet short no and yes are accepted once; silence and noise never manufacture a turn", async () => {
  const { api, voice, capture, type, read } = await begin();
  await expect(capture()).rejects.toMatchObject({
    code: "VOICE_PERMISSION_REQUIRED",
  });
  await api.post("me/consents", { voice: true });
  for (const sample of ["no", "yes"]) {
    const { capture_id } = await capture();
    const key = randomUUID();
    const received = { action: "final", sample, capture_id };
    const next = await voice(received, key);
    expect(next).toMatchObject({
      mode: "voice",
      voice_state: "accepted",
      last_answer: sample === "no" ? "No." : "Yes.",
      capture_id: null,
    });
    expect(await voice(received, key)).toEqual(next);
    await expect(voice(received)).rejects.toMatchObject({
      code: "STALE_CAPTURE",
    });
  }
  const current = await read();
  let misses = 0;
  for (const sample of ["silence", "noise", "noise"]) {
    const { capture_id } = await capture();
    const result = await voice({ action: "final", sample, capture_id });
    misses++;
    expect(result).toMatchObject({
      misses,
      voice_state: "missed",
      mode: misses >= 2 ? "text" : "voice",
      capture_id: null,
      last_answer: current.last_answer,
      prompt: current.prompt,
    });
    expect(result.notice).toMatch(/type/i);
  }
  expect(
    (await pool.query("select mode from turns where member_id=$1", [api.owner]))
      .rows,
  ).toEqual([{ mode: "voice" }, { mode: "voice" }]);
  const typed = await type({ text: "No smoking" });
  expect(typed).toMatchObject({ mode: "text", misses: 0 });
  expect(
    (
      await pool.query(
        "select missed_total,recovered_by_text from interviews where member_id=$1",
        [api.owner],
      )
    ).rows,
  ).toEqual([{ missed_total: 3, recovered_by_text: 1 }]);
});

test("M2-01 CR-04 a partial caption is ephemeral and switching to text cancels the original callback", async () => {
  const { api, voice, capture, type, read } = await begin();
  await api.post("me/consents", { voice: true });
  const { capture_id } = await capture();
  const partial = await voice({
    action: "partial",
    sample: "commitment",
    capture_id,
  });
  expect(partial.caption).toBe("I want a");
  expect((await read()).caption).toBeNull();
  expect((await api.get("me/profile")).review.facts).toEqual([]);
  const typed = await voice({ action: "text" });
  expect(typed).toMatchObject({
    capture_id: null,
    mode: "text",
    prompt: partial.prompt,
  });
  await expect(
    voice({ action: "final", sample: "commitment", capture_id }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  const next = await type({
    text: `${partial.caption} committed relationship.`,
  });
  expect(next.topic).toBe("Your week");
  const resumed = await capture();
  expect(resumed.capture_id).not.toBe(capture_id);
  await expect(
    voice({ action: "partial", sample: "yes", capture_id }),
  ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  expect((await read()).capture_id).toBe(resumed.capture_id);
  expect(
    (await pool.query("SELECT mode FROM turns WHERE member_id=$1", [api.owner]))
      .rows,
  ).toEqual([{ mode: "text" }]);
});

test("M2-01 microphone denial, provider outage and disconnect preserve the open question and typing", async () => {
  const { api, voice, capture, type, interview } = await begin();
  await api.post("me/consents", { voice: true });
  for (const sample of ["denied", "failure", "disconnect"]) {
    const { capture_id } = await capture();
    const result = await voice({ action: "final", capture_id, sample });
    expect(result).toMatchObject({
      voice_state: sample === "denied" ? "denied" : "disconnected",
      mode: "text",
      capture_id: null,
      topic: interview.topic,
      prompt: interview.prompt,
      last_answer: null,
    });
    expect(result.notice).toMatch(/typ/i);
    await expect(
      voice({ action: "final", capture_id, sample: "yes" }),
    ).rejects.toMatchObject({ code: "STALE_CAPTURE" });
  }
  expect((await type({ text: "I want commitment." })).topic).toBe("Your week");
});

test("M2-01 CR-04 interrupt, mute, pause, withdrawal and regrant each invalidate captures; another owner cannot submit", async () => {
  const { api, path, voice, capture, read } = await begin();
  const other = await begin("B");
  await api.post("me/consents", { voice: true });
  await other.api.post("me/consents", { voice: true });
  for (const action of ["interrupt", "mute", "pause", "withdraw", "switch"]) {
    const { capture_id } = await capture();
    const late = { action: "final", sample: "yes", capture_id };
    await expect(other.api.post(`${path}/voice`, late)).rejects.toMatchObject({
      status: 404,
    });
    if (action === "pause") {
      await api.post(`${path}/pause`, {});
      expect(await api.post("interviews", {})).toMatchObject({
        mode: "text",
        capture_id: null,
      });
    } else if (action === "withdraw") {
      await api.post("me/consents", { voice: false });
      expect((await read()).mode).toBe("text");
      await expect(capture()).rejects.toMatchObject({ status: 403 });
      await api.post("me/consents", { voice: true });
    } else if (action === "switch") {
      await capture();
    } else
      expect(await voice({ action })).toMatchObject({
        voice_state: action === "mute" ? "muted" : "interrupted",
        capture_id: null,
      });
    await expect(voice(late)).rejects.toMatchObject({ status: 409 });
  }
  expect((await api.get("me/profile")).review.facts).toEqual([]);
});

test("M2-02 CR-02 eight active voice minutes exclude pauses, provider stalls and background time; opt out without forcing a turn", async () => {
  const { api, voice, capture, path, read } = await begin();
  await api.post("me/consents", { voice: true });
  const first = await capture();
  await advance(60);
  await voice({ action: "processing", capture_id: first.capture_id });
  await advance(300);
  expect(await read()).toMatchObject({
    voice_seconds: 60,
    active_seconds: 60,
    elapsed_seconds: 360,
    voice_state: "thinking",
  });
  await voice({
    action: "final",
    capture_id: first.capture_id,
    sample: "commitment",
  });
  await api.post(`${path}/pause`, {});
  await advance(600);
  await api.post("interviews", {});
  await capture();
  await advance(419);
  expect(await read()).toMatchObject({
    voice_seconds: 479,
    voice_remaining_seconds: 1,
    core_complete: false,
  });
  await advance(1);
  const due = await read();
  expect(due).toMatchObject({
    voice_seconds: 480,
    topic: "Review",
    extended: false,
    core_complete: true,
  });
  const result = await api.post(`${path}/finish`, {
    request_private_report: false,
    expected_interview_revision: due.revision,
  });
  expect(result.review.missing_required).toContain("availability");
  expect((await read()).capture_id).toBeNull();
  await advance(10);
  expect(await read()).toMatchObject({
    active_seconds: 480,
    elapsed_seconds: 1380,
    status: "finished",
  });
});

test("M2-02 CR-02 extension is explicit, accepts an in-flight reply after its five active minutes and never extends again", async () => {
  const { api, voice, capture, type, read } = await begin();
  await api.post("me/consents", { voice: true });
  await expect(type({ extend: true })).rejects.toMatchObject({ status: 409 });
  const first = await capture();
  await advance(480);
  expect((await read()).core_complete).toBe(true);
  const extension = await type({ extend: true });
  expect(extension).toMatchObject({
    topic: "Optional depth",
    extended: true,
    voice_remaining_seconds: 300,
  });
  expect(extension.prompt).toMatch(/skip/i);
  await expect(
    voice({ action: "final", capture_id: first.capture_id, sample: "yes" }),
  ).rejects.toMatchObject({ status: 409 });
  const last = await capture();
  await advance(299);
  expect(await read()).toMatchObject({
    core_complete: false,
    voice_remaining_seconds: 1,
  });
  await advance(1);
  expect((await read()).core_complete).toBe(true);
  await expect(capture()).rejects.toMatchObject({ status: 409 });
  await advance(5);
  expect(
    await voice({
      action: "final",
      capture_id: last.capture_id,
      sample: "example",
    }),
  ).toMatchObject({
    last_answer: "We talked over coffee.",
    core_complete: true,
    voice_remaining_seconds: 0,
    voice_seconds: 785,
  });
  await expect(type({ extend: true })).rejects.toMatchObject({ status: 409 });
});

test("M2-03 CR-11 a spoken route request clarifies hide or forget, previews before effect, rejects stale edits, replays once", async () => {
  const { api, type, path, read } = await begin();
  await type({
    text: "I run on Saturdays. My route is ROUTE-X. I can travel 20 minutes.",
  });
  const result = await api.post(`${path}/finish`, {
    request_private_report: false,
    expected_interview_revision: (await read()).revision,
  });
  await expect(
    api.post("me/edits/voice", { sample: "route" }),
  ).rejects.toMatchObject({ status: 403 });
  await api.post("me/consents", { voice: true });
  const draft = await api.post("me/edits/voice", { sample: "route" });
  expect(draft.text).toBe(
    "Remove my running route but keep the weekend activity.",
  );
  const running = result.review.facts.find((f) => f.field === "running_day");
  if (!running) throw new Error("RUNNING_MISSING");
  const shared = await api.post("me/profile/confirm", {
    expected_profile_revision: result.profile_revision,
    facts: [
      {
        fact_id: running.fact_id,
        strength: "preference",
        use_for_matching: true,
        share_allowed: true,
        approved_wording: "I enjoy weekend runs",
      },
    ],
  });
  const input = {
    expected_profile_revision: shared.profile_revision,
    text: draft.text,
  };
  await expect(api.post("me/edits/preview", input)).rejects.toMatchObject({
    code: "CLARIFY_ROUTE",
  });
  const stale = await api.post("me/edits/preview", {
    ...input,
    route_action: "forget",
  });
  expect(stale.changes).toMatchObject([
    {
      field: "route",
      before: "ROUTE-X",
      after: "Forget route and erase its source",
    },
  ]);
  expect(await api.get("me/profile")).toEqual(shared);
  const hide = await api.post("me/edits/preview", {
    ...input,
    route_action: "hide",
  });
  const hidden = await api.post(`me/edits/${hide.edit_id}/confirm`, {
    expected_profile_revision: hide.base_profile_revision,
    fact_ids: hide.changes.map((c) => c.fact_id),
  });
  expect(hidden.review.facts.find((f) => f.field === "route")).toMatchObject({
    value: "ROUTE-X",
    private_only: true,
  });
  await expect(
    api.post(`me/edits/${stale.edit_id}/confirm`, {
      expected_profile_revision: stale.base_profile_revision,
      fact_ids: stale.changes.map((c) => c.fact_id),
    }),
  ).rejects.toMatchObject({ code: "STALE" });
  const preview = await api.post("me/edits/preview", {
    ...input,
    expected_profile_revision: hidden.profile_revision,
    route_action: "forget",
  });
  const token = randomUUID();
  const apply = () =>
    api.post(
      `me/edits/${preview.edit_id}/confirm`,
      {
        expected_profile_revision: preview.base_profile_revision,
        fact_ids: preview.changes.map((c) => c.fact_id),
      },
      token,
    );
  const forgotten = await apply();
  expect(await apply()).toEqual(forgotten);
  expect(forgotten.review.portrait).toEqual(["I enjoy weekend runs"]);
  expect(forgotten.review.matching).toEqual(["Running · Saturday"]);
  expect(
    forgotten.review.facts.find((f) => f.field === "travel_limit")?.value,
  ).toBe("20 minutes");
  expect(JSON.stringify(forgotten)).not.toContain("ROUTE-X");
  expect(
    (
      await pool.query(
        "select 1 from turns where member_id=$1 and text like '%ROUTE-X%'",
        [api.owner],
      )
    ).rowCount,
  ).toBe(0);
});

test("M2-06 CR-10 direct audio references, prohibited disclosures and fabricated callbacks are rejected before durable intake", async () => {
  const { api, voice, capture, type, read } = await begin();
  await api.post("me/consents", { voice: true });
  const { capture_id } = await capture();
  for (const body of [
    { action: "partial", capture_id, sample: "I have diabetes." },
    {
      action: "final",
      capture_id,
      sample: "yes",
      text: "I only date Asian women.",
    },
    {
      action: "final",
      capture_id,
      sample: "yes",
      audio_url: "https://example.invalid",
    },
  ])
    await expect(voice(body)).rejects.toMatchObject({ status: 422 });
  await expect(type({ text: "I have diabetes." })).rejects.toMatchObject({
    status: 422,
  });
  expect(await read()).toMatchObject({ last_answer: null, caption: null });
  expect(
    (await pool.query("SELECT id FROM turns WHERE member_id=$1", [api.owner]))
      .rowCount,
  ).toBe(0);
});

test("M2-01 local speech fixtures have playable MP3 assets and independently scored synthetic error cases", async () => {
  const clips = [
    ...Object.keys({ ...samples, ...edits }).map((k) =>
      sampleClip(k as Sample | EditSample),
    ),
    ...Object.values(voicePrompts).map(promptClip),
  ].filter((p): p is string => p !== null);
  expect(new Set(clips).size).toBe(26);
  for (const clip of clips) {
    const binary = await readFile(
      new URL(`../apps/web/public${clip}`, import.meta.url),
    );
    expect(binary.length).toBeGreaterThan(1000);
    expect(binary.subarray(0, 3).toString()).toBe("ID3");
  }
  const bad = scoreSpeech(
    "I can travel 20 minutes on Saturdays.",
    "She can't commute 45 hours on Sundays.",
  );
  expect(bad).toMatchObject({
    weekday: 1,
    number: 1,
    unit: 1,
    speaker: 1,
    negation: 1,
    intent: 1,
    words: 7,
    errors: 6,
  });
  expect(bad.word_error_rate).toBeCloseTo(6 / 7);
  expect(scoreSpeech("No", "No.")).toMatchObject({
    words: 1,
    errors: 0,
    word_error_rate: 0,
  });
  expect(scoreSpeech("", "").word_error_rate).toBeNull();
});

test("M2-06 M2-01 faulty provider output cannot become a caption or saved turn", async () => {
  const { api, voice, capture, read } = await begin();
  await api.post("me/consents", { voice: true });
  const { capture_id } = await capture();
  const provider = vi.spyOn(speech, "transcribe");
  try {
    for (const action of ["partial", "final"]) {
      provider.mockReturnValueOnce({
        kind: "recognized",
        text: "I have diabetes.",
      });
      await expect(
        voice({ action, sample: "weekend", capture_id }),
      ).rejects.toMatchObject({ code: "REPHRASE_PRIVATELY" });
      provider.mockReturnValueOnce({
        kind: "recognized",
        text: "I run on Sundays.",
      });
      await expect(
        voice({ action, sample: "weekend", capture_id }),
      ).rejects.toMatchObject({ code: "VOICE_MISMATCH" });
    }
  } finally {
    provider.mockRestore();
  }
  expect(await read()).toMatchObject({ last_answer: null, caption: null });
  expect((await api.get("me/profile")).review.facts).toEqual([]);
});

test("M2-03 CR-11 spoken Saturday correction requires the same approval as typing and supersedes the prior report exactly once", async () => {
  const { api, type, path, read } = await begin();
  await api.post("me/consents", { voice: true, report: true });
  await type({ text: "I run on Sundays. I can travel 20 minutes." });
  const result = await api.post(`${path}/finish`, {
    expected_interview_revision: (await read()).revision,
    request_private_report: true,
  });
  const spoken = await api.post("me/edits/voice", { sample: "saturday" });
  const preview = await api.post("me/edits/preview", {
    expected_profile_revision: result.profile_revision,
    ...spoken,
  });
  const typed = await api.post("me/edits/preview", {
    expected_profile_revision: result.profile_revision,
    text: "I run on Saturdays.",
  });
  expect(typed.changes).toEqual(preview.changes);
  expect(typed.changes).toMatchObject([
    { before: "Sunday", after: "Saturday", field: "running_day" },
  ]);
  expect(await api.countRuns()).toBe(1);
  const change = {
    expected_profile_revision: preview.base_profile_revision,
    fact_ids: preview.changes.map((c) => c.fact_id),
  };
  const key = randomUUID();
  const update = () =>
    api.post(`me/edits/${preview.edit_id}/confirm`, change, key);
  const after = await update();
  expect(await update()).toEqual(after);
  expect(
    after.review.facts.find((f) => f.field === "running_day"),
  ).toMatchObject({ value: "Saturday", confirmed: true, share_allowed: false });
  await expect(
    api.post(`me/edits/${typed.edit_id}/confirm`, change),
  ).rejects.toMatchObject({ code: "STALE" });
  expect(await api.get("me/profile")).toEqual(after);
  expect(await api.countRuns()).toBe(2);
  expect(await api.get("me/report")).toMatchObject({
    report_revision: 2,
    state: "queued",
  });
});
