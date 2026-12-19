import { strict as assert } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { samples, type Sample } from "../packages/contracts/voice";
import { pool } from "../packages/db/core";
import { scoreSpeech } from "../packages/domain/voice";
import { speech } from "../packages/providers/voice";
import { advance, member, reset, start } from "./helpers";

// A fixed clock checks accounting and recovery. There are no human timing
// or recognition estimates. Do not write speech, member IDs or evidence.
type Mode = "typed" | "voice" | "recovery";
async function exercise(mode: Mode, actor: string, pace: number) {
  const api = await member(actor, false);
  let state = await api.post("interviews", {});
  const path = `interviews/${state.id}`;
  if (mode !== "typed") await api.post("me/consents", { voice: true });
  async function say(sample: Sample) {
    const { capture_id } = await api.post(`${path}/voice`, {
      action: "start",
      expected_interview_revision: state.revision,
    });
    await advance(pace);
    await api.post(`${path}/voice`, { action: "processing", capture_id });
    await advance(1);
    state = await api.post(`${path}/voice`, {
      action: "final",
      capture_id,
      sample,
    });
  }
  let recoverySeconds: number | null = null;
  for (const sample of [
    "commitment",
    "weekend",
    "boundary",
    "plans",
    "travel",
  ] as const) {
    if (mode === "recovery" && sample === "weekend") {
      const before = state.elapsed_seconds;
      await say("noise");
      assert.equal(state.misses, 1);
      state = await api.post(`${path}/voice`, {
        action: "text",
        expected_interview_revision: state.revision,
      });
      recoverySeconds = state.elapsed_seconds - before;
    } else if (mode !== "typed") {
      await say(sample);
      continue;
    }
    await advance(2 * pace);
    state = await api.post(`${path}/turns`, {
      client_turn_id: crypto.randomUUID(),
      mode: "text",
      text: samples[sample].text,
    });
  }
  assert(state.core_complete);
  const profile = await api.post(`${path}/finish`, {
    expected_interview_revision: state.revision,
    request_private_report: false,
  });
  assert.equal(profile.review.missing_required.length, 0);
  const {
    rows: [counters],
  } = await pool.query<{ missed_total: number; recovered_by_text: number }>(
    "SELECT missed_total,recovered_by_text FROM interviews WHERE member_id=$1 AND status='finished'",
    [api.owner],
  );
  assert.equal(counters.recovered_by_text, Number(mode === "recovery"));
  // One voluntary travel edit in each run. Check that the permission scope
  // and the number of persisted corrections survive replay.
  const draft =
    mode === "typed"
      ? { text: "I can travel 30 minutes." }
      : await api.post("me/edits/voice", { sample: "travel_edit" });
  const preview = await api.post("me/edits/preview", {
    ...draft,
    expected_profile_revision: profile.profile_revision,
  });
  await advance(pace);
  const key = crypto.randomUUID();
  const confirm = () =>
    api.post(
      `me/edits/${preview.edit_id}/confirm`,
      {
        expected_profile_revision: preview.base_profile_revision,
        fact_ids: preview.changes.map((f) => f.fact_id),
      },
      key,
    );
  const result = await confirm();
  assert.deepEqual(await confirm(), result);
  assert.deepEqual(result.review.portrait, []);
  const {
    rows: [{ corrections }],
  } = await pool.query(
    "SELECT count(*)::int AS corrections FROM turns WHERE member_id=$1 AND origin='correction'",
    [api.owner],
  );
  assert.equal(corrections, 1);
  return {
    active: state.active_seconds,
    elapsed: state.elapsed_seconds,
    voice: state.voice_seconds,
    corrections,
    miss_overhead: recoverySeconds,
    ...counters,
  };
}
function p90(values: number[]) {
  return (
    values.sort((a, b) => a - b)[Math.ceil(values.length * 0.9) - 1] ?? null
  );
}
async function run() {
  const groups = [];
  for (const mode of ["typed", "voice", "recovery"] as const) {
    await reset();
    const records = [];
    for (const [index, actor] of ["A", "B", "C"].entries())
      records.push(await exercise(mode, actor, 2 + index));
    groups.push({
      mode,
      n: records.length,
      core_completions: records.length,
      missed: records.reduce((sum, row) => sum + row.missed_total, 0),
      recovered: records.reduce((sum, row) => sum + row.recovered_by_text, 0),
      confirmed_corrections: records.reduce(
        (sum, row) => sum + row.corrections,
        0,
      ),
      active_seconds_p90: p90(records.map((r) => r.active)),
      elapsed_seconds_p90: p90(records.map((r) => r.elapsed)),
      voice_seconds_p90: p90(records.map((r) => r.voice)),
      extra_seconds_from_miss_p90: p90(
        records.flatMap((r) => r.miss_overhead ?? []),
      ),
    });
  }
  const summary = {
    synthetic: true,
    clock: start,
    adapter: speech.version,
    groups,
    injected_error_oracle: scoreSpeech(
      "I can travel 20 minutes on Saturdays.",
      "She can't commute 45 hours on Sundays.",
    ),
  };
  const output = JSON.stringify(summary, null, 2);
  await mkdir(".local", { recursive: true });
  await writeFile(".local/modes.json", `${output}\n`);
  console.log(output);
}
run()
  .catch(() => {
    console.error("MODE_CHECK_FAILED");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
