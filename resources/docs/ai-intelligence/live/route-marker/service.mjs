// Compare the exact Fold7 service against the matched, pinned replay.
// --measure takes the first replay's isolated speech directory. No new inference.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expected, table, hash, read } from "../inputs.mjs";
import { scratch, get } from "../recovery/fixed.mjs";

const eq = assert.deepStrictEqual;
const base = import.meta.dirname;
const artifact = (name) => readFileSync(join(base, name));
const prior = JSON.parse(artifact("results.json"));
eq(
  hash(artifact("results.json")),
  "aed8cc1f6bf4519a9b65987dd7dd4a1e594f4513bd0718944edc166dd4412f27",
);
const fixed =
  "734b92f31bb5bd13f67e0b84472faec1f4a0f45913d76a6e480523e1ed0bce66";
const head = "384b418471eb21fbd89705fb2fe2fe96f33677ba";
const helper =
  "9c47e1b85c708a97e5fe68a99dcc64ae984015112f67ccf4cb730346eaa95d8f";
const ids = expected.map((r) => r.id);
const names = ["gb", "us", "text"];
const groups = ["control", "live"];
const digest = (rows) => hash(JSON.stringify(rows));
const answer = (r) =>
  Object.fromEntries(
    Object.keys(expected[ids.indexOf(r.id)]).map((k) => [k, r[k]]),
  );
const withoutTime = (rows) =>
  rows.map((r) => ({ ...r, actual: r.actual.map(({ ms, ...x }) => x) }));
const dispatch = (rows) =>
  rows.flatMap((r) =>
    r.actual.map((c) => [r.id, c.status, c.expected, c.label ?? null, c.ms]),
  );
const labels = (rows) => rows.map((c) => c.slice(0, 4));
function measure(old) {
  const before = (name) => JSON.parse(readFileSync(join(old, name + ".json")));
  const result = {
    base_revision: head,
    service_sha256: fixed,
    helper_sha256: helper,
    decoder_sha256: prior.decoder_sha256,
    comparison_sha256: hash(artifact("results.json")),
    model: prior.model,
    stage_sha256: hash(artifact("stage.py")),
    case_ids: ids,
    inputs: {},
    controls: {},
  };
  for (const name of names) {
    const input = (result.inputs[name] = {});
    for (const mode of groups) {
      const key = mode + "-" + name;
      const d = get(key),
        p = before(key);
      eq(p.service, prior.service_sha256);
      eq(p.tested_revision, prior.revision);
      eq(d.source, name);
      eq(d.live, mode === "live");
      eq(d.tested_revision, head);
      eq(d.baseline, prior.baseline_sha256);
      eq(d.service, fixed);
      eq(d.input_digest, p.input_digest);
      assert(!d.receipt && !d.batch);
      eq(
        d.rows.map((r) => r.id),
        ids,
      );
      eq(
        d.rows.flatMap((r) => r.failures),
        [],
      );
      eq(
        d.probes.flatMap((r) => r.failures),
        [],
      );
      eq([d.failures, d.changed, d.callChanges], [[], [], []]);
      eq(d.rows.map(answer), expected);
      for (const row of d.rows)
        eq(row.heard, name === "text" ? [] : table[row.id]);
      for (const k of ["rows", "probes"])
        eq(
          withoutTime(d[k]),
          withoutTime(p[k]),
          key + " " + k + " differs from the original service",
        );
      eq(d.actual_calls, dispatch(d.rows).length);
      input[mode] = {
        start: d.started_utc,
        finish: d.finished_utc,
        passed: d.passed,
        total: d.total,
        failures: d.failures,
        changed: d.changed,
        dispatch_changes: d.callChanges,
        transcript_sha256: d.input_digest,
        projection_sha256: digest(d.rows.map(answer)),
        matching_rows: withoutTime(d.rows).length,
        matching_probes: d.probes.length,
        primary: dispatch(d.rows),
        probes: dispatch(d.probes),
      };
    }
  }
  const controls = JSON.parse(read("live/recovery/after.json"));
  for (const kind of ["boundaries", "edits"]) {
    const d = get(kind);
    eq(d.tested_revision, head);
    eq(d.application_sha256, fixed);
    eq(d.rows, before(kind).rows);
    eq(d.rows, controls[kind]);
    result.controls[kind] = d.rows.length;
  }
  return result;
}
const fresh = process.argv[2] === "--measure";
eq(process.argv.length, fresh ? 4 : 2);
const data = fresh
  ? measure(process.argv[3])
  : JSON.parse(artifact("service.json"));
eq(data.stage_sha256, hash(artifact("stage.py")));
eq(data.base_revision, head);
eq(data.service_sha256, fixed);
eq(data.helper_sha256, helper);
eq(data.decoder_sha256, prior.decoder_sha256);
eq(data.comparison_sha256, hash(artifact("results.json")));
eq(data.case_ids, ids);
eq(data.controls, { boundaries: 9, edits: 6 });
eq(data.model, "ministral-3:8b");
eq(Object.keys(data.inputs), names);
for (const name of names) {
  const target = prior.inputs[name];
  eq(Object.keys(data.inputs[name]), groups);
  for (const mode of groups) {
    const d = data.inputs[name][mode];
    const reference = mode === "live" ? target.live : target.offline;
    eq(d.transcript_sha256, target.recognition?.transcript_sha256);
    eq(d.projection_sha256, digest(expected));
    eq(
      [d.passed, d.total, d.matching_rows, d.matching_probes],
      [79, 79, 79, mode === "live" ? 13 : 0],
    );
    eq([d.failures, d.changed, d.dispatch_changes], [[], [], []]);
    assert(Date.parse(d.start) < Date.parse(d.finish));
    for (const k of ["primary", "probes"]) {
      eq(labels(d[k]), labels(reference[k]));
      for (const [id, status, want, got, ms] of d[k]) {
        eq(status, "200");
        eq(got, want, id);
        assert(Number.isInteger(ms) && ms >= 0);
        assert(!["R11", "R07", "R08"].includes(id));
      }
    }
  }
}
if (fresh)
  writeFileSync(
    join(scratch, "service.json"),
    JSON.stringify(data, null, 2) + "\n",
    { flag: "wx", mode: 0o600 },
  );
console.log(
  "Matched service",
  fixed,
  "against 59d27e8. All 79 outcomes and call sequences per input match offline and live, with no edits. State controls unchanged.",
);
