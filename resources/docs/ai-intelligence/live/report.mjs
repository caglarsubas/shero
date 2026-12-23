// Build a receipt in ignored scratch. The published baseline and the saved
// comparison are never overwritten by a replay. No transcript is exported.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import {
  baseline,
  dir,
  expected,
  hash,
  read,
  table,
  utterances,
  substitutions,
} from "./inputs.mjs";

const mode = process.argv[2];
assert(["--synthetic", "--human"].includes(mode));
const human = mode === "--human";
const path = (name) => join(dir, "../.local/speech", name + ".json");
const get = (name) => JSON.parse(readFileSync(path(name), "utf8"));
const digest = hash(read("verification/77169ac.json"));
const revision = get(human ? "control-human" : "control-text").tested_revision;
const batch = human ? get("human").batch : undefined;
if (human) assert(/^[0-9a-f]{32}$/.test(batch));
const base = new Map(expected.map((r) => [r.id, r]));
assert.equal(base.size, 79);
assert(expected.every((r) => r.failures.length === 0));
const score = (rows) => ({
  passed: rows.filter((r) => !r.failures.length).length,
  total: rows.length,
});
const byId = (rows, fn) => Object.fromEntries(rows.map((r) => [r.id, fn(r)]));
const failed = (rows) =>
  byId(
    rows.filter((r) => r.failures.length),
    (r) => r.failures,
  );
const casesFor = (count) =>
  Object.keys(table).filter((id) =>
    table[id].every((u) => Number(u.slice(1)) <= count),
  );

function classify(rows) {
  const log = rows.flatMap((r) => r.actual.map((c) => ({ id: r.id, ...c })));
  assert(
    log.every(
      (c) => Number.isInteger(c.ms) && c.ms >= 0 && c.status !== "pending",
    ),
  );
  const ms = log.map((c) => c.ms).sort((a, b) => a - b);
  const quantile = (q) => ms[Math.ceil(ms.length * q) - 1] ?? null;
  return {
    cases: rows.filter((r) => r.actual.length).length,
    attempts: log.length,
    correct: log.filter((c) => c.status === "200" && c.expected === c.label)
      .length,
    ...(human ? {} : { p50_ms: quantile(0.5), p95_ms: quantile(0.95), log }),
  };
}

function audio(source) {
  const { metrics: m } = get(source);
  assert.equal(m.source, source);
  assert.equal(m.sample_count, m.rows.length);
  assert.deepEqual(
    m.rows.map((r) => r.id),
    utterances.slice(0, m.sample_count).map((u) => u.id),
  );
  assert.equal(m.exact, m.rows.filter((r) => !r.edits).length);
  assert.equal(
    m.word_edits,
    m.rows.reduce((n, r) => n + r.edits, 0),
  );
  assert.equal(
    m.words,
    m.rows.reduce((n, r) => n + r.reference_words, 0),
  );
  const { rows, ...settings } = m;
  return {
    ...(!human
      ? {
          ...settings,
          edits_by_utterance: byId(
            rows.filter((r) => r.edits),
            (r) => r.edits,
          ),
        }
      : {
          sample_count: m.sample_count,
          exact: m.exact,
          word_edits: m.word_edits,
          words: m.words,
        }),
    wer_percent: Number(((100 * m.word_edits) / m.words).toFixed(2)),
  };
}

function run(source, live, ids) {
  const d = get((live ? "live-" : "control-") + source);
  assert.equal(d.batch, batch);
  assert.equal(d.source, source);
  assert.equal(d.live, live);
  assert.equal(d.tested_revision, revision);
  assert.equal(d.baseline, digest);
  assert.equal(d.service, baseline.source.application_sha256);
  assert.deepEqual(
    d.rows.map((r) => r.id),
    ids,
  );
  const checked = score(d.rows);
  assert.equal(checked.total, d.total);
  assert.equal(checked.passed, d.passed);
  const failures = failed(d.rows);
  assert.deepEqual(Object.keys(failures), d.failures);
  const projected = (r) =>
    Object.fromEntries(Object.keys(base.get(r.id)).map((k) => [k, r[k]]));
  const changes = d.rows.filter((r) => !same(projected(r), base.get(r.id)));
  assert.deepEqual(
    changes.map((r) => r.id),
    d.changed,
  );
  if (!live && source === "text") assert.equal(changes.length, 0);
  const calls = classify(d.rows);
  assert.equal(calls.attempts, d.actual_calls);
  if (!live) assert(!calls.attempts && !d.probes.length);
  const result = {
    ...(!human
      ? {
          start: d.started_utc,
          end: d.finished_utc,
          elapsed_ms: Date.parse(d.finished_utc) - Date.parse(d.started_utc),
        }
      : {}),
    all: checked,
    conversation: score(d.rows.filter((r) => !/^[ES]/.test(r.id))),
    direct_review: score(d.rows.filter((r) => /^[ES]/.test(r.id))),
    failures,
    changed: changes.map((r) => r.id),
    ...(human
      ? {}
      : {
          different_steps: byId(changes, (r) => ({
            steps: r.steps,
            routes: r.routes,
            attempts: r.calls,
          })),
          observed_utterance_count: d.rows.flatMap((r) => r.heard).length,
        }),
    classifier: calls,
  };
  if (live) {
    const eligible = d.probes.filter(
      (r) => !r.id.startsWith("C") && r.id !== "R11",
    );
    const local = d.probes.filter((r) => !eligible.includes(r));
    result.probes = {
      eligible: score(eligible),
      local: score(local),
      failures: failed(d.probes),
      classifier: classify(d.probes),
    };
    if (!human) {
      result.probes.local_ids = local.map((r) => r.id);
      result.routes = Object.fromEntries(
        ["local", "engine", "fallback"].map((k) => [
          k,
          d.rows.flatMap((r) => r.routes).filter(([router]) => router === k)
            .length,
        ]),
      );
      result.injected_fault_ids = d.rows
        .filter((r) => r.calls > r.actual.length)
        .map((r) => r.id);
    }
  }
  return { result, rows: d.rows };
}

const report = {
  tested_revision: revision,
  application_sha256: baseline.source.application_sha256,
  baseline_revision: baseline.tested_revision,
  baseline_sha256: digest,
  classifier: "ministral-3:8b",
  cohorts: {},
};
for (const name of human ? ["human"] : ["text", "reference", "us", "gb"]) {
  const asr = ["us", "gb", "human"].includes(name) ? audio(name) : undefined;
  const ids = casesFor(asr?.sample_count ?? 65);
  const control = run(name, false, ids);
  const cohort = { recognition: asr, control: control.result };
  if (name !== "reference") {
    const live = run(name, true, ids);
    const old = byId(control.rows, (r) => r.failures);
    cohort.live = live.result;
    cohort.new_failures_vs_same_input_stub = live.rows
      .filter((r) => !old[r.id].length && r.failures.length)
      .map((r) => r.id);
    cohort.different_failures_vs_same_input_stub = live.rows
      .filter((r) => !same(old[r.id], r.failures))
      .map((r) => r.id);
    if (!human)
      cohort.short_script = score(
        live.rows.filter((r) => casesFor(15).includes(r.id)),
      );
  }
  report.cohorts[name] = cohort;
}
if (!human) {
  const decoded = get("gb").transcripts;
  report.three_question_check = {
    replacements: Object.keys(substitutions),
    same_as_decoded: Object.entries(substitutions).every(
      ([k, v]) => decoded[k] === v,
    ),
    control: run("substitutions", false, casesFor(65)).result,
  };
  const b = get("boundaries");
  assert.equal(b.tested_revision, revision);
  assert.equal(b.application_sha256, report.application_sha256);
  report.boundaries = b.rows;
  report.case_ids = casesFor(65);
  report.short_script_ids = casesFor(15);
  report.human = "unmeasured in this synthetic comparison";
}
const out = JSON.stringify(report, null, 2) + "\n";
assert(
  !/"transcripts?"\s*:|Bearer |127\.0\.0\.1|\/Users\/|\/private\/|request_id|fact_id|"text":\s*"/i.test(
    out,
  ),
);
writeFileSync(path(human ? "human-scores" : "results"), out, { mode: 0o600 });
if (human && get("human").batch === batch) unlinkSync(path("human"));
for (const [source, c] of Object.entries(report.cohorts))
  console.log(
    source,
    JSON.stringify({
      control: c.control.all,
      live: c.live?.all,
      failed: Object.keys(c.live?.failures ?? {}),
      actual: c.live?.classifier.attempts,
      probes: c.live?.probes.classifier.attempts,
    }),
  );
