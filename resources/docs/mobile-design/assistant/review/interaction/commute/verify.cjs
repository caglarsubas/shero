// Check saved browser observations against both historical application trees.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const hash = (b) => createHash("sha256").update(b).digest("hex");
const read = (f) => readFileSync(path.resolve(__dirname, f));
const git = (...args) => execFileSync("git", args, { cwd: __dirname });
const { runs, sources, screens } = JSON.parse(read("results.json"));
const [previous, current] = Object.keys(sources);
assert.equal(previous, "89c48794ed347df303b88e58120941f0a6993e6a");
assert.equal(current, "ea7faaa94468f16af803fb5a51f1f1d7ba9f88dd");
for (const [revision, { source }] of Object.entries(sources)) {
  const files = git(
    "ls-tree",
    "-r",
    "--full-tree",
    "--name-only",
    revision,
    "--",
    "apps/web/app",
    "packages",
  )
    .toString()
    .trim()
    .split("\n")
    .sort();
  assert.equal(files.length, 213);
  assert.equal(
    hash(
      files
        .map((f) => hash(git("show", revision + ":" + f)) + "  " + f + "\n")
        .join(""),
    ),
    source,
  );
}
const commute = Array.from({ length: 7 }, (_, i) => "C0" + (i + 1));
const [baseline, ...fixed] = runs;
assert.equal(baseline.revision, previous);
assert.equal(baseline.unexpectedWrites, 0);
assert.deepEqual(baseline.commuteMisses, commute);
for (const id of commute) assert.match(baseline.steps[id], /draft \+ Save$/);
assert.deepEqual(
  fixed.map((r) => r.layout),
  ["chromium-384", "webkit-320", "webkit-402", "chromium-749"],
);
for (const r of fixed) {
  assert.equal(r.revision, current);
  assert.equal(r.unexpectedWrites, 0);
  assert.deepEqual(r.commuteMisses, []);
  assert.deepEqual(r.classifierRequests, ["D02", "D03"]);
  assert.equal(Object.keys(r.steps).length, 15);
  for (const id of commute)
    assert.equal(
      r.steps[id],
      "local answer → local clarify → local answer → local draft + Save",
    );
  for (const id of ["D01", "D02", "D03"]) {
    assert.equal(r.steps[id], baseline.steps[id]);
    assert.match(r.steps[id], /answer → local draft \+ Save$/);
  }
  assert.equal(r.steps.X01, "local answer → " + r.steps.C01);
  assert.equal(r.steps.X02, "local answer");
  assert.equal(
    r.steps.X03,
    "local answer → local clarify → local draft + Save",
  );
  assert.equal(r.steps.X04, "local answer → local clarify");
  assert.equal(r.steps.X05, r.steps.D01);
  assert.deepEqual(r.stale, ["X05"]);
  assert.deepEqual(r.cancel, [
    ...commute,
    "D01",
    "D02",
    "D03",
    "X01",
    "X03",
    "X04",
  ]);
  assert(r.directCancel && r.tabs === 11 && r.direct === "#memory");
  assert.deepEqual(
    r.correction.map((c) => c.id),
    ["P01", "P02"],
  );
  for (const c of r.correction) {
    assert(c.travelExample && c.cancel);
    const change =
      c.id === "P01"
        ? ["travel_limit", "30 minutes", "20 minutes"]
        : ["example", "My commute is 45 minutes", "My commute is 20 minutes"];
    assert.deepEqual(c.previews, [
      [422, []],
      [201, [change]],
    ]);
  }
  console.log(
    r.layout,
    "15 passed. Wrong recovery example reproduced. Private correction control passed.",
  );
}
const doc = read("README.md").toString();
for (const [f, sha] of Object.entries(screens)) {
  const data = read(f);
  assert.equal(hash(data), sha, f);
  assert.equal(data.readUInt32BE(16), f.startsWith("webkit") ? 320 : 384);
  assert.equal(data.readUInt32BE(20), f.startsWith("webkit") ? 568 : 749);
  assert(doc.includes("(" + f + ")"));
}
for (const [, href] of doc.matchAll(/\]\(([^)]+)\)/g)) {
  if (!href.startsWith("https://"))
    assert(existsSync(path.resolve(__dirname, href.split("#")[0])), href);
}
console.log(Object.keys(screens).length, "screenshots verified");
