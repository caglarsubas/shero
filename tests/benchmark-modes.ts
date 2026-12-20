import { strict as assert } from "node:assert";
import { tick } from "../apps/worker/jobs";
import { mkdir, writeFile } from "node:fs/promises";
import type { Profile } from "../packages/contracts/interview";
import { samples, type Sample } from "../packages/contracts/voice";
import { pool } from "../packages/db/core";
import { scoreSpeech } from "../packages/domain/voice";
import { speech } from "../packages/providers/voice";
import { advance, member, reset, start } from "./helpers";

// A fixed clock checks accounting and recovery. There are no human timing
// or recognition estimates. Do not write speech, member IDs or evidence.
const modes = ["typed", "voice", "recovery", "interrupted"] as const;
type Mode = (typeof modes)[number];
// Compare member-visible evidence and choices, excluding generated identifiers
// and timestamps that differ between runs. Keep the comparison in memory.
function choices({ review }: Profile) {
  return {
    facts: review.facts
      .map((f) => ({
        field: f.field,
        value: f.value,
        label: f.label,
        quote: f.quote,
        span: f.evidence_span,
        confirmed: f.confirmed,
        strength: f.strength,
        matching: f.use_for_matching,
        canMatch: f.can_match,
        privateOnly: f.private_only,
        sharing: f.share_allowed,
        approved: f.approved_wording,
        suggested: f.suggested_wording,
      }))
      .sort((a, b) => a.field.localeCompare(b.field)),
    portrait: review.portrait,
    matching: review.matching,
    missing: review.missing_required,
    skipped: review.skipped,
    uncertain: review.uncertain,
  };
}
async function exercise(mode: Mode, actor: string, pace: number) {
  const api = await member(actor, true);
  let state = await api.post("interviews", {});
  const path = `interviews/${state.id}`;
  if (mode !== "typed") await api.post("me/consents", { voice: true });
  let toVoice = 0;
  let toText = 0;
  async function say(sample: Sample) {
    const before = state.mode;
    const { capture_id, mode: opened } = await api.post(`${path}/voice`, {
      action: "start",
      expected_interview_revision: state.revision,
    });
    assert.equal(opened, "voice");
    if (before === "text") toVoice++;
    await advance(pace);
    await api.post(`${path}/voice`, { action: "processing", capture_id });
    await advance(1);
    state = await api.post(`${path}/voice`, {
      action: "final",
      capture_id,
      sample,
    });
  }
  const prompts: string[] = [];
  let recoverySeconds: number | null = null;
  for (const sample of [
    "commitment",
    "coffee",
    "picnic",
    "boundary",
    "travel",
  ] as const) {
    prompts.push(state.prompt);
    if (mode === "interrupted" && sample === "coffee") {
      // The caption is never a fact. The simulated 40-second pause is
      // excluded from both voice and active time, but included in elapsed.
      const opened = await api.post(`${path}/voice`, {
        action: "start",
        expected_interview_revision: state.revision,
      });
      const event = {
        sample,
        capture_id: opened.capture_id,
        expected_interview_revision: opened.revision,
      };
      const caption = await api.post(`${path}/voice`, {
        action: "partial",
        ...event,
      });
      assert(caption.caption);
      assert.equal(caption.turn_count, state.turn_count);
      await advance(pace);
      const pause = await api.post(`${path}/pause`, {});
      await advance(40);
      state = await api.post("interviews", {});
      assert.equal(state.mode, "text");
      assert.equal(state.capture_id, null);
      assert.equal(state.prompt, caption.prompt);
      assert.equal(state.active_seconds, pause.active_seconds);
      assert.equal(state.elapsed_seconds - pause.elapsed_seconds, 40);
      await assert.rejects(
        api.post(`${path}/voice`, { action: "final", ...event }),
        { code: "STALE_CAPTURE" },
      );
      toText++;
    } else if (mode === "recovery" && sample === "coffee") {
      const before = state.elapsed_seconds;
      await say("noise");
      assert.equal(state.misses, 1);
      assert.equal(state.mode, "voice");
      state = await api.post(`${path}/voice`, {
        action: "text",
        expected_interview_revision: state.revision,
      });
      assert.equal(state.mode, "text");
      toText++;
      assert.equal(state.prompt, prompts.at(-1));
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
  assert.equal((await api.get("me/setup")).voice, mode !== "typed");
  assert.equal(toText, Number(mode === "interrupted" || mode === "recovery"));
  assert.equal(toVoice, mode === "typed" ? 0 : 1 + toText);
  assert.equal(state.capture_id, null);
  assert(state.core_complete);
  assert.equal(state.turn_count, prompts.length);
  const profile = await api.post(`${path}/finish`, {
    expected_interview_revision: state.revision,
    request_private_report: true,
  });
  assert.equal(profile.review.missing_required.length, 0);
  const {
    rows: [counters],
  } = await pool.query<{ missed_total: number; recovered_by_text: number }>(
    "SELECT missed_total,recovered_by_text FROM interviews WHERE member_id=$1 AND status='finished'",
    [api.owner],
  );
  assert.equal(counters.missed_total, Number(mode === "recovery"));
  assert.equal(counters.recovered_by_text, Number(mode === "recovery"));
  // One voluntary travel edit in each run. Check that the permission scope
  // and the number of persisted corrections survive replay.
  // The local fixture clock advances only by the scripted review delay.
  async function clockSeconds() {
    const {
      rows: [row],
    } = await pool.query<{ now: number }>(
      "SELECT extract(epoch FROM instant)::int AS now FROM local_clock",
    );
    return row.now;
  }
  const editStart = await clockSeconds();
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
  const correctionSeconds = (await clockSeconds()) - editStart;
  assert.equal(correctionSeconds, pace);
  assert.deepEqual(await confirm(), result);
  assert.deepEqual(result.review.portrait, []);
  const {
    rows: [{ corrections }],
  } = await pool.query(
    "SELECT count(*)::int AS corrections FROM turns WHERE member_id=$1 AND origin='correction'",
    [api.owner],
  );
  assert.equal(corrections, 1);
  const boundary = result.review.facts.find((f) => f.field === "boundary");
  assert(boundary && !boundary.confirmed);
  await api.post("me/profile/confirm", {
    expected_profile_revision: result.profile_revision,
    facts: [
      {
        fact_id: boundary.fact_id,
        strength: "requirement",
        use_for_matching: false,
        share_allowed: false,
      },
    ],
  });
  await tick();
  const report = await api.get("me/report");
  assert(report?.content);
  const sections = report.content.sections;
  assert.equal(sections.length, 10);
  const latest = await api.get("me/profile");
  assert(
    latest.review.facts.every((f) => !f.use_for_matching && !f.share_allowed),
  );
  const passages = sections.map(({ evidence, ...section }) => {
    assert.equal(section.state, "supported");
    assert(evidence.length > 0);
    return {
      ...section,
      sources: evidence.map((source) => {
        const fact = latest.review.facts.find(
          (f) => f.fact_id === source.fact_id,
        );
        assert(fact);
        assert.equal(fact.revision, source.source_revision);
        assert.equal(fact.source_turn_id, source.source_turn_id);
        assert.equal(fact.quote, source.quote);
        return {
          field: source.field,
          quote: source.quote,
          span: source.evidence_span,
          requirement: source.requirement,
        };
      }),
    };
  });
  return {
    comparison: {
      prompts,
      progress: state.progress,
      initial: choices(profile),
      corrected: choices(result),
      confirmed: choices(latest),
      opening: [
        report.content.quote,
        report.content.observation,
        report.content.question,
      ],
      passages,
    },
    active: state.active_seconds,
    elapsed: state.elapsed_seconds,
    voice: state.voice_seconds,
    corrections,
    correctionSeconds,
    toText,
    toVoice,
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
  const typed: Awaited<ReturnType<typeof exercise>>["comparison"][] = [];
  for (const mode of modes) {
    await reset();
    const records = [];
    for (const [index, actor] of ["A", "B", "C"].entries())
      records.push(await exercise(mode, actor, 2 + index));
    for (const [index, record] of records.entries()) {
      if (mode === "typed") typed.push(record.comparison);
      else assert.deepEqual(record.comparison, typed[index]);
    }
    groups.push({
      mode,
      n: records.length,
      core_completions: records.length,
      full_reports: records.filter((r) => r.comparison.passages.length === 10)
        .length,
      interruption_count: mode === "interrupted" ? records.length : 0,
      resumed_without_recording_and_rejected_late_finals:
        mode === "interrupted" ? records.length : 0,
      entered_voice_from_text: records.reduce((sum, r) => sum + r.toVoice, 0),
      returned_to_text: records.reduce((sum, r) => sum + r.toText, 0),
      scripted_correction_seconds_p90: p90(
        records.map((r) => r.correctionSeconds),
      ),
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
    same_prompts_progress_review_and_choices_after_correction: true,
    same_private_report_and_cited_spans: true,
    timing_basis:
      "Scripted service clock, no playback or participant timing. One 40-second pause per interrupted run.",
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
