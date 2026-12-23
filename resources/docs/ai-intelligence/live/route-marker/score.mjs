// Compare the immutable runner's per-case projections against the original
// 79 and the prior duration-guard replay. No synthesis, recognition or inference.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { expected, utterances, hash, read, table, dir } from "../inputs.mjs";
import { fixedService, scratch, misses } from "../recovery/fixed.mjs";

const base = import.meta.dirname;
const file = (f) => readFileSync(join(base, f));
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: base,
  encoding: "utf8",
}).trim();
const controls = JSON.parse(read("live/recovery/after.json"));
const oldData = read("live/first-pass/duration-guard/results.json");
assert.equal(
  hash(oldData),
  "a7f1628356cc8924f69a58415777479f86a6e1bdcd683127169931d72a8a42f4",
);
const old = JSON.parse(oldData);
assert.equal(old.revision, commit);
assert.equal(old.service_sha256, fixedService);
const prior = JSON.parse(read("live/results.json"));
const original = hash(read("verification/77169ac.json"));
const audio = read("live/first-pass/audio.json");
const manifest = JSON.parse(audio);
assert.equal(process.argv.length, 2);
const decoder = hash(file("decoder.py"));
const cache = (name) => JSON.parse(readFileSync(join(scratch, name + ".json")));
const receipts = join(scratch, "..", "first-pass", decoder);
const raw = (name) => JSON.parse(readFileSync(join(receipts, name + ".json")));
const ids = expected.map((r) => r.id);
const previous = misses.map((r) => r.id);
const project = (r, i) =>
  Object.fromEntries(Object.keys(expected[i]).map((k) => [k, r[k]]));
const different = (a, b) => !isDeepStrictEqual(a, b);
assert.equal(original, old.baseline_sha256);
assert.deepEqual(ids, old.case_ids);
assert.equal(ids.length, 79);
assert.equal(
  decoder,
  "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e",
);
assert.equal(
  hash(audio),
  "41c335318063f05b1fcd31c9c5ec910c06b82e63d904647806d3aabd6d9b273b",
);
assert.equal(
  hash(read("live/recovery/after.json")),
  "4a0c4bb3cb50cd999e3390f7394a8d113d15057bd30018513a3264bb438fc2b6",
);
assert(!existsSync(join(scratch, "capture.json")));
const report = {
  revision: commit,
  service_sha256: fixedService,
  decoder_sha256: decoder,
  audio_manifest_sha256: hash(audio),
  baseline_sha256: original,
  prior_sha256: hash(oldData),
  replay_scripts: Object.fromEntries(
    ["measure.py", "checks.py", "score.mjs"].map((s) => [s, hash(file(s))]),
  ),
  model: "ministral-3:8b",
  case_ids: ids,
  inputs: {},
};
const keys = utterances.map((u) => u.id);
const checks = raw("checks");
assert.equal(checks.decoder_sha256, decoder);
report.checks = checks;

// Use the initial word scoring code unchanged and only after decoding.
function scores(data) {
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-IB",
        "-c",
        `
import sys,json
sys.path.insert(0,sys.argv[1])
from speech import words,distance,SCRIPT
hyp=json.load(sys.stdin)
out={}
for row in SCRIPT:
 key=row["id"]
 ref=words(row["text"])
 out[key]=[len(ref),distance(ref,words(hyp[key]))]
print(json.dumps(out))
`,
        dir,
      ],
      { input: JSON.stringify(data), encoding: "utf8" },
    ),
  );
}
function dispatch(rows) {
  return rows.flatMap((r) =>
    r.actual.map((c) => [r.id, c.status, c.expected, c.label ?? null, c.ms]),
  );
}
function evaluate(d, source, isLive) {
  assert.equal(d.source, source);
  assert.equal(d.live, isLive);
  assert.equal(d.tested_revision, commit);
  assert.equal(d.service, fixedService);
  assert.equal(d.baseline, original);
  assert(!d.receipt && !d.batch);
  assert.deepEqual(
    d.rows.map((r) => r.id),
    ids,
  );
  const result = d.rows;
  const failed = result.filter((r) => r.failures.length);
  const changed = result.flatMap((r, i) =>
    different(project(r, i), expected[i]) ? [r.id] : [],
  );
  assert.deepEqual(changed, d.changed);
  assert.deepEqual(
    d.failures,
    failed.map((r) => r.id),
  );
  assert.equal(d.passed, ids.length - failed.length);
  assert.equal(d.total, ids.length);
  for (const r of result)
    assert.deepEqual(r.heard, source === "text" ? [] : table[r.id]);
  const primary = dispatch(result);
  assert.equal(d.actual_calls, primary.length);
  const probes = dispatch(d.probes);
  if (!isLive) assert.equal(primary.length + probes.length, 0);
  return {
    start: d.started_utc,
    finish: d.finished_utc,
    passed: d.passed,
    conversation: result.slice(0, 62).filter((r) => !r.failures.length).length,
    review: result.slice(62).filter((r) => !r.failures.length).length,
    failures: Object.fromEntries(failed.map((r) => [r.id, r.failures])),
    changed,
    changed_dispatch_counts: d.callChanges,
    primary,
    probes,
    probe_failures: d.probes.filter((p) => p.failures.length).map((p) => p.id),
    probes_kept_local: d.probes.filter(
      (p) => p.expected === null && !p.actual.length && !p.failures.length,
    ).length,
  };
}
for (const source of ["gb", "us", "text"]) {
  const offline = cache("control-" + source),
    live = cache("live-" + source);
  const a = evaluate(offline, source, false),
    b = evaluate(live, source, true);
  const was = Object.keys(old.inputs[source].live.failures);
  const row = {
    offline: a,
    live: b,
    prior_failures: was,
    recovered: was.filter((id) => !live.failures.includes(id)),
    regressions: live.failures.filter((id) => !was.includes(id)),
    added_by_live: live.failures.filter((id) => !offline.failures.includes(id)),
    targeted: {},
  };
  if (source !== "text") {
    const batch = raw(source);
    assert.equal(batch.source, source);
    assert.equal(batch.decoder_sha256, decoder);
    assert.equal(batch.audio_sha256, manifest.clips[source].stimulus_sha256);
    assert.equal(
      batch.audio_sha256,
      prior.cohorts[source].recognition.stimulus_sha256,
    );
    const t = batch.transcripts;
    assert.deepEqual(Object.keys(t), keys);
    assert.deepEqual(cache(source), batch);
    const digest = hash(JSON.stringify(t));
    assert.equal(live.input_digest, digest);
    assert.equal(offline.input_digest, digest);
    const counts = scores(t);
    const total = Object.values(counts).reduce((s, c) => s + c[0], 0);
    const errors = Object.values(counts).reduce((s, c) => s + c[1], 0);
    const before = old.inputs[source].recognition;
    const originalText = Object.fromEntries(
      utterances.map((u) => [u.id, u.text]),
    );
    const previousText = { ...originalText, ...before.raw_differences };
    assert.equal(hash(JSON.stringify(previousText)), before.transcript_sha256);
    row.recognition = {
      raw_marker: t.U12,
      raw_changes: keys.filter((k) => previousText[k] !== t[k]),
      fixed_words: keys.filter((k) => before.word_errors[k] && !counts[k][1]),
      new_misses: keys.filter((k) => !before.word_errors[k] && counts[k][1]),
      start: batch.started_utc,
      finish: batch.finished_utc,
      pcm_sha256: batch.audio_sha256,
      transcript_sha256: digest,
      clips: keys.length,
      turns: live.rows.reduce((n, r) => n + r.heard.length, 0),
      reference_words: total,
      word_edits: errors,
      word_errors: Object.fromEntries(
        keys.filter((k) => counts[k][1]).map((k) => [k, counts[k][1]]),
      ),
      raw_differences: Object.fromEntries(
        utterances
          .filter((u) => t[u.id] !== u.text)
          .map((u) => [u.id, t[u.id]]),
      ),
    };
  }
  for (const r of live.rows)
    if ([...previous, "G1-04", "G3-03", "R02", "S02", "R11"].includes(r.id))
      row.targeted[r.id] = {
        heard: r.heard,
        steps: r.steps,
        routes: r.routes,
        attempts: r.calls ?? r.actual.length,
        real: r.actual.length,
      };
  report.inputs[source] = row;
  console.log(
    source,
    a.passed,
    b.passed,
    "raw regressions",
    row.regressions,
    "steps changed vs frozen",
    b.changed,
    "actual",
    b.primary.length,
    b.probes.length,
  );
}
for (const kind of ["boundaries", "edits"]) {
  const d = cache(kind);
  assert.equal(d.tested_revision, commit);
  assert.equal(d.application_sha256, fixedService);
  assert.deepEqual(d.rows, controls[kind]);
  report[kind + "_unchanged"] = d.rows.length;
}
const text = JSON.stringify(report, null, 2) + "\n";
assert(
  !/Bearer |127\.0\.0\.1|\/Users\/|\/private\/|request_id|fact_id|member_id|device_id|serial_number/i.test(
    text,
  ),
);
writeFileSync(join(scratch, "route-marker.json"), text, {
  mode: 0o600,
  flag: "wx",
});
