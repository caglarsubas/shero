// Compare service behavior and actual inference separately. Results are
// generated in ignored scratch. Only the reviewed receipts are published.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { baseline, dir, expected, hash, read, table } from "../inputs.mjs";
import {
  get,
  inputs,
  corrected,
  fixedService,
  misses,
  scratch,
} from "./fixed.mjs";

const [mode] = process.argv.slice(2);
assert(["--before", "--candidate", "--after"].includes(mode));
const before = mode === "--before";
const root = resolve(dir, "../../../..");
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const revision = git("rev-parse", "HEAD");
const source = before ? baseline.source.application_sha256 : fixedService;
const original = JSON.parse(read("live/results.json"));
const reference = hash(read("verification/77169ac.json"));
const ids = expected.map((r) => r.id);
assert.deepEqual(ids, original.case_ids);
assert.equal(ids.length, 79);
assert(expected.every((r) => !r.failures.length));
const edited = misses.map((m) => m.id);
const capture = before ? null : get("capture");
const review = before ? null : corrected(revision);
const targets = [
  "apps/web/app/ask-choices.tsx",
  "apps/web/app/ask-voice.tsx",
  "apps/web/app/ask.css",
  "apps/web/app/ask.tsx",
  "apps/web/app/review.tsx",
  "apps/web/app/shero.tsx",
  "packages/contracts/ask.ts",
  "packages/db/ask-review.ts",
  "packages/db/interview.ts",
  "apps/web/app/private-review.css",
  "scripts/ask_isolated.py",
];
if (mode !== "--candidate") {
  assert.equal(
    git(
      "status",
      "--porcelain",
      "--",
      "apps/web/app",
      "packages",
      "tests/helpers.ts",
      "scripts/ask_isolated.py",
    ),
    "",
  );
}
const report = {
  revision,
  scope: mode.slice(2),
  application_sha256: source,
  baseline_sha256: reference,
  original_comparison_sha256: hash(read("live/results.json")),
  case_ids: ids,
  files: before
    ? undefined
    : Object.fromEntries(
        targets.map((f) => [f, hash(readFileSync(join(root, f)))]),
      ),
  classifier: "ministral-3:8b",
  cohorts: {},
};
if (capture) {
  assert.equal(capture.other.length, 4);
  assert(capture.other.every((r) => !r.sends && r.cleared));
  report.component = {
    engine: "Headless Chromium " + capture.chromium,
    component_sha256: capture.component_sha256,
    selector_focus: capture.selector_focus,
    bounds: capture.bounds,
    captures_sha256: review.receipt,
    explicit_edits: capture.edits.map(
      ({ id, u, mode, reviewed, before, after }) => ({
        id,
        u,
        mode,
        reviewed,
        before,
        after,
      }),
    ),
    other: capture.other,
  };
}
const score = (rows) => rows.filter((r) => !r.failures.length).length;
const failureMap = (rows) =>
  Object.fromEntries(
    rows.filter((r) => r.failures.length).map((r) => [r.id, r.failures]),
  );
function actual(rows) {
  const calls = rows.flatMap((r) =>
    r.actual.map((c) => [r.id, c.status, c.label ?? null, c.expected, c.ms]),
  );
  for (const [, status, , expected, ms] of calls)
    assert(status !== "pending" && expected && Number.isInteger(ms));
  return {
    attempts: calls.length,
    correct: calls.filter(([, s, l, e]) => s === "200" && e === l).length,
    // Compact successful dispatch log. Repetitions of a case are separate calls.
    calls_by_case: Object.fromEntries(
      rows
        .filter((r) => r.actual.length)
        .map((r) => [
          r.id,
          r.actual.map((c) => [c.status, c.label ?? null, c.expected, c.ms]),
        ]),
    ),
  };
}
for (const name of before
  ? ["text", "us", "gb"]
  : ["text", "us", "gb", "corrected"]) {
  const stub = get("control-" + name),
    live = get("live-" + name);
  const referenceCohort = name === "corrected" ? "gb" : name;
  const prior = original.cohorts[referenceCohort].live;
  const input =
    name === "corrected"
      ? hash(JSON.stringify(review.transcripts))
      : inputs[name]?.sha256;
  if (name === "gb" || name === "us")
    assert.equal(hash(JSON.stringify(get(name).transcripts)), input);
  for (const d of [stub, live]) {
    assert.equal(d.source, name);
    assert.equal(d.live, d === live);
    assert.equal(d.tested_revision, revision);
    assert.equal(d.service, source);
    assert.equal(d.baseline, reference);
    if (!before) assert.equal(d.input_digest, input);
    if (name === "corrected") assert.equal(d.receipt, review.receipt);
    assert.deepEqual(
      d.rows.map((r) => r.id),
      ids,
    );
    if (name !== "text")
      assert.deepEqual(
        d.rows.map((r) => r.heard),
        ids.map((k) => table[k]),
      );
    const changed = d.rows
      .filter(
        (r, i) =>
          !same(
            expected[i],
            Object.fromEntries(Object.keys(expected[i]).map((k) => [k, r[k]])),
          ),
      )
      .map((r) => r.id);
    assert.deepEqual(d.changed, changed);
    assert.equal(score(d.rows), d.passed);
    assert.equal(d.total, 79);
    assert.deepEqual(d.failures, Object.keys(failureMap(d.rows)));
  }
  assert.equal(stub.actual_calls, 0);
  const primary = actual(live.rows),
    probes = actual(live.probes);
  assert.equal(primary.attempts, live.actual_calls);
  const changedFaults = live.rows
    .filter((r) => r.calls > r.actual.length)
    .map((r) => r.id);
  const current = failureMap(live.rows);
  const local = live.probes.filter((r) => r.expected === null);
  report.cohorts[name] = {
    reference_cohort: referenceCohort,
    input_sha256: input,
    offline: {
      start: stub.started_utc,
      finish: stub.finished_utc,
      passed: stub.passed,
      failures: failureMap(stub.rows),
    },
    live: {
      start: live.started_utc,
      finish: live.finished_utc,
      passed: live.passed,
      conversation: score(live.rows.slice(0, 62)),
      direct_review: score(live.rows.slice(62)),
      failures: current,
      changed_from_frozen: live.changed,
      regressions_vs_reference: live.failures.filter(
        (id) => !Object.hasOwn(prior.failures, id),
      ),
      recovered_vs_reference: Object.keys(prior.failures).filter(
        (id) => !(id in current),
      ),
      failures_added_by_live: live.failures.filter(
        (id) => !stub.failures.includes(id),
      ),
      simulated_faults: changedFaults,
      primary,
      probes: {
        ...probes,
        local_kept: score(local),
        failed: failureMap(live.probes),
      },
    },
    affected: Object.fromEntries(
      live.rows
        .filter((r) => edited.includes(r.id))
        .map((r) => [
          r.id,
          {
            routes: r.routes,
            steps: r.steps,
            attempts: r.calls ?? r.actual.length,
            actual: r.actual.length,
          },
        ]),
    ),
  };
}
for (const kind of ["boundaries", "edits"]) {
  const result = get(kind);
  assert.equal(result.tested_revision, revision);
  assert.equal(result.application_sha256, source);
  report[kind] = result.rows;
}
const safe = JSON.stringify(report, null, 2) + "\n";
assert(
  !/Bearer |127\.0\.0\.1|\/Users\/|\/private\/|request_id|fact_id|"transcripts?"\s*:|ROUTE-X/i.test(
    safe,
  ),
);
writeFileSync(join(scratch, report.scope + ".json"), safe, { mode: 0o600 });
for (const [source, c] of Object.entries(report.cohorts)) {
  const a = c.live;
  console.log(
    source,
    "offline",
    c.offline.passed,
    "live",
    a.passed,
    "new failures",
    a.regressions_vs_reference,
    "resolved",
    a.recovered_vs_reference,
  );
}
