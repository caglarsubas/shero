// Compare like-for-like IDs using a fresh run, or audit only the saved result.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { digest, read } from "../suite/isolated.mjs";

const local = (name) => readFileSync(join(import.meta.dirname, name), "utf8");
const run = (script, mode) => {
  const r = spawnSync(process.execPath, [script, mode], {
    cwd: import.meta.dirname,
    encoding: "utf8",
    timeout: 240000,
  });
  assert(
    [0, 1].includes(r.status),
    script + " incomplete. " + r.stderr.split("\n")[0],
  );
  if (mode === "--check") return assert.equal(r.status, 0);
  const result = JSON.parse(r.stdout);
  assert.equal(r.status, Number(result.rows.some((x) => x.failures.length)));
  return result;
};
function compare(before, after) {
  const ids = (rows) => rows.map((r) => r.id);
  assert.deepEqual(ids(after), ids(before));
  const selected = (predicate) =>
    ids(after.filter((a, i) => predicate(a, before[i])));
  return {
    passed: after.filter((x) => x.failures.length === 0).length,
    total: after.length,
    fixed: selected((a, b) => b.failures.length && !a.failures.length),
    failed: selected((a) => a.failures.length),
    regressions: selected((a, b) => a.failures.length && !b.failures.length),
    changed_passing_steps: selected(
      (a, b) =>
        !b.failures.length &&
        JSON.stringify(a.steps) !== JSON.stringify(b.steps),
    ),
    new_failure_codes: after.flatMap((a, i) =>
      a.failures
        .filter((c) => !before[i].failures.includes(c))
        .map((c) => a.id + " " + c),
    ),
  };
}
function main() {
  const mode = process.argv[2] || "--strict";
  assert(
    process.argv.length <= 3 &&
      ["--strict", "--check", "--json"].includes(mode),
    "Use compare.mjs [--strict | --check | --json]",
  );
  run("../suite/run.mjs", "--check");
  const original = JSON.parse(local("../verification/2fc2136.json"));
  const baseline = JSON.parse(local("before.json"));
  const observed = JSON.parse(read("observed.json"));
  const inputs = JSON.parse(local("cases.json"));
  assert.equal(original.rows.length, 41);
  assert.equal(baseline.rows.length, 21);
  assert.equal(original.suite_sha256, observed.suite_sha256);
  assert.deepEqual(
    original.rows.map((r) => r.id),
    observed.rows.map((r) => r.id),
  );
  assert(original.rows.every((r) => !r.failures.length));
  assert.deepEqual(
    baseline.rows.map((r) => r.id),
    inputs.map(([id]) => id),
  );
  assert.equal(baseline.synthetic, true);
  assert.equal(baseline.total, baseline.rows.length);
  assert.equal(
    baseline.passed,
    baseline.rows.filter((r) => !r.failures.length).length,
  );
  assert.equal(original.original_result_sha256, digest(read("observed.json")));
  assert.deepEqual(
    baseline.rows.filter((r) => r.failures.length).map((r) => r.id),
    ["C01", "C02", "C03", "C04", "C05", "C06", "C07"],
  );
  assert.equal(
    baseline.suite_sha256,
    digest(
      [
        local("cases.json"),
        local("run.mjs"),
        local("evaluate.mjs"),
        read("cases.json"),
        read("rules.mjs"),
        read("isolated.mjs"),
      ]
        .map(digest)
        .join("\n"),
    ),
  );
  let record;
  if (mode === "--check") {
    record = JSON.parse(local("after.json"));
  } else {
    const started = new Date();
    const frozen = run("../suite/run.mjs", "--json");
    const routing = run("run.mjs", "--json");
    assert.equal(
      frozen.application_sha256,
      routing.application_sha256,
      "Application changed between replays",
    );
    record = {
      synthetic: true,
      started_utc: started.toISOString(),
      finished_utc: new Date().toISOString(),
      tested_revision: routing.tested_revision,
      application_sha256: routing.application_sha256,
      node: routing.node,
      postgres: routing.postgres,
      frozen: { suite_sha256: frozen.suite_sha256, rows: frozen.rows },
      routing: { suite_sha256: routing.suite_sha256, rows: routing.rows },
    };
  }
  assert.equal(record.synthetic, true);
  assert.equal(record.frozen.suite_sha256, original.suite_sha256);
  assert.equal(record.routing.suite_sha256, baseline.suite_sha256);
  assert.match(record.application_sha256, /^[a-f0-9]{64}$/);
  if (record.tested_revision !== null)
    assert.match(record.tested_revision, /^[a-f0-9]{40}$/);
  const summary = {
    frozen: compare(original.rows, record.frozen.rows),
    routing: compare(baseline.rows, record.routing.rows),
  };
  if (mode === "--check") {
    // Audit the published-fix observations described in README. Fresh runs
    // are scored by the two evaluators, never by matching a recorded reply.
    assert.deepEqual(summary, record.summary);
    assert(record.tested_revision);
    assert.deepEqual(
      record.frozen.rows,
      original.rows.map(({ id, steps, failures }) => ({ id, steps, failures })),
    );
    for (const [i, before] of baseline.rows.entries()) {
      const after = record.routing.rows[i];
      if (!before.failures.length) assert.deepEqual(after, before);
      else {
        assert.equal(after.calls, 0);
        assert.deepEqual(after.steps, [
          "local answer",
          "local clarify",
          "local answer",
          "local draft",
        ]);
      }
    }
  }
  const groups = Object.values(summary);
  const total = groups.reduce((n, g) => n + g.passed, 0);
  if (mode === "--json")
    console.log(JSON.stringify({ ...record, summary }, null, 2));
  else {
    console.log(
      (mode === "--check" ? "Saved" : "Fresh") +
        " comparison. " +
        total +
        "/62 passed. " +
        groups.flatMap((g) => g.regressions).length +
        " regressions.",
    );
    console.log(record.tested_revision ?? "Local working copy");
    for (const [name, g] of Object.entries(summary))
      console.log(
        name,
        g.passed + "/" + g.total,
        "fixed",
        g.fixed.length,
        "failed",
        g.failed.join(", ") || "none",
        "new failure codes",
        g.new_failure_codes.length,
        "changed passing paths",
        g.changed_passing_steps.length,
      );
  }
  return total === 62 ? 0 : 1;
}
try {
  process.exitCode = main();
} catch (e) {
  console.error("Comparison incomplete. " + e.message.split("\n")[0]);
  process.exitCode = 2;
}
