// Offline consistency checks for the recorded browser measurements.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const report = require("./browser.json");
const digest = (x) => assert.match(x, /^[0-9a-f]{64}$/);
const sha = (x) => createHash("sha256").update(x).digest("hex");
const dims = ["chromium-384", "webkit-384"];
const expected = report.cases;
assert.deepEqual(
  report.matrix.map((r) => r.engine + "-" + r.width),
  dims,
);
assert.deepEqual(
  Object.values(expected).map((g) => g.length),
  [10, 18, 1, 14, 12, 6, 4],
);
for (const h of [report.app, report.runner, report.decoder]) digest(h);
assert.deepEqual(
  [report.sourceFiles, report.compiledFiles, report.runnerFiles],
  [232, 98, 13],
);
for (const [name, h] of Object.entries(report.prototype)) {
  const bytes = fs.readFileSync(path.join(__dirname, "../../..", name));
  assert.equal(sha(bytes), h);
}
let counted = 0;
for (const run of report.matrix) {
  assert.equal(run.height, 748);
  const names = Object.keys(expected);
  assert.deepEqual(Object.keys(run.groups), names);
  Object.values(run.groups).forEach(digest);
  const size = names.reduce((n, k) => n + expected[k].length, 0);
  assert.equal(run.checked, size);
  counted += size;
  assert.deepEqual(Object.keys(run.typing), expected.type);
  assert.deepEqual(Object.values(run.typing), [
    "read",
    "read",
    "read",
    "private",
    "change",
    "outside",
    "outside",
    "outside",
    "outside",
    "outside",
    "private",
    "private",
    "unclear",
    "unclear",
  ]);
  assert.deepEqual(Object.keys(run.transient), expected.fault);
  assert.deepEqual(
    Object.values(run.transient),
    [2, 2, 2, 2, 3, 2, 2, 2, 2, 1, 1, 1],
  );
  assert(run.heldMs >= 12500);
  assert.deepEqual([run.lookups, run.liveAtPost, run.activeAtEnd], [6, 0, 0]);
  for (const s of ["read", "unclear"]) {
    assert.equal(run.keys[s].length, 5);
    assert(run.keys[s].every((x) => x >= 0));
  }
  const { flow: f, exit: e } = run;
  for (const trial of [f, e]) {
    digest(trial.digest);
    assert(trial.stopped && trial.active === 0);
  }
  assert.deepEqual(
    [f.lookups, f.starts, f.cancels, f.typed, f.advances, f.recheck, f.exit],
    [1, 9, 2, 1, 9, 1, null],
  );
  assert(
    f.uninterruptedMs > 10000 &&
      f.targets === 540 &&
      f.minimumHeight >= 44 &&
      f.keyboardGap > 0,
  );
  assert.deepEqual([f.cancelX, f.cancelWidth], [19.2, 167]);
  assert.deepEqual(
    [e.lookups, e.starts, e.cancels, e.typed, e.advances, e.exit],
    [0, 0, 1, 0, 1, "close"],
  );
}
assert.equal(counted, 130);
console.log(
  counted,
  "browser checks, two full runs and two explicit exits verified.",
);
module.exports = report;
const timing = require("./timing.json");
assert.equal(timing.after.runner, report.runner);
assert.equal(
  timing.before.runner,
  "edf5e73f5eba079363b98d4c31926b55a501a4dddc428400f9bbc7a7b43cb9f4",
);
for (const key of ["before", "after"]) {
  const current = key === "after";
  const expectedModes = current
    ? ["fast", "slow", "held", "pending"]
    : ["fast", "slow", "held"];
  const records = timing[key].comparisons;
  assert.equal(records.length, 2 * expectedModes.length);
  for (const engine of ["chromium", "webkit"]) {
    const checks = records.filter((r) => r.engine === engine);
    assert.deepEqual(
      checks.map((r) => r.scenario),
      expectedModes,
    );
    for (const t of checks) {
      assert.equal(t.reachedNext, current || t.scenario === "fast");
      assert.equal(t.scorePresent, t.reachedNext);
      assert.equal(t.checkpointBeforeAsk, current);
      assert.equal(t.nextHitSamples, 15);
      assert.equal(
        t.recheckMs.length,
        { fast: 0, slow: 1, held: 2, pending: 1 }[t.scenario],
      );
      if (t.scenario === "held") assert(t.readMs >= 8000);
      if (t.scenario === "slow") assert(t.recheckMs[0] >= 1500);
      digest(t.digest);
    }
  }
}
assert.deepEqual(
  timing.negative.map((r) => r.scenario),
  ["before Ask", "different subject", "reused request ID", "after advancing"],
);
for (const n of timing.negative) {
  digest(n.digest);
  assert(n.blocked && n.checkpoint && n.unexpectedRequests === 0);
}
console.log(
  "Verified six initial comparisons, eight corrected timing checks and four blocked requests.",
);
