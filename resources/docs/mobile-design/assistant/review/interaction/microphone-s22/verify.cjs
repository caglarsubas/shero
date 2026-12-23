// Run in the project checkout. Verifies the stored evidence and its source revision offline.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { inspect, records, summarize, sha } = require("./receipts.cjs");
const browser = require("./browser.cjs");
const results = require("./results.json");
const timing = require("./timing.json");
const pairs = JSON.parse(
  fs
    .readFileSync(path.join(__dirname, "pairs.js"), "utf8")
    .replace(/^(?:\/\/ prettier-ignore\s+)?const pairs = /, "")
    .replace(/;\s*$/, ""),
);
const git = (...args) =>
  execFileSync("git", args, { cwd: __dirname, maxBuffer: 48 * 1024 * 1024 });
const repo = git("rev-parse", "--show-toplevel").toString().trim();
const rev = results.commit;
assert.match(rev, /^[a-f0-9]{40}$/);
git("merge-base", "--is-ancestor", rev, "HEAD");
const folder = "resources/docs/validation/voice-microphone/";
const tree = new Map(
  git("ls-tree", "--full-tree", "-r", "-z", rev)
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((l) => {
      const [info, name] = l.split("\t");
      return [name, info.split(" ")[2]];
    }),
);
function pinned(name) {
  assert(tree.has(name), name);
  const bytes = fs.readFileSync(path.join(repo, name));
  const object = createHash("sha1")
    .update("blob " + bytes.length + "\0")
    .update(bytes)
    .digest("hex");
  assert.equal(tree.get(name), object, name);
  return bytes;
}
const read = (name) => pinned(folder + name);
assert.equal(read("BUILD_ID").toString().trim(), browser.build);
assert.equal(results.build, browser.build);
for (const m of ["app", "runner", "decoder"])
  assert.equal(results[m], browser[m]);
assert.equal(results.posture, "DEFAULT");
for (const [key, total] of [
  ["app", browser.sourceFiles],
  ["runner", browser.runnerFiles],
]) {
  const data = read(key + ".sha256");
  assert.equal(sha(data), browser[key]);
  const files = records(data);
  assert.equal(files.size, total);
  if (key === "runner")
    assert.equal(
      files.get("tests/fold/microphone.ts"),
      timing.after.runnerFile,
    );
  assert.equal(
    files.get(
      "resources/docs/ai-intelligence/live/microphone/retest/decoder.py",
    ),
    browser.decoder,
  );
  for (const [name, h] of files) {
    const bytes = git("cat-file", "blob", rev + ":" + name);
    assert.equal(sha(bytes), h, name);
  }
}
const original = results.interrupted;
const legacy = read("s22-first/interrupted.json");
assert.equal(sha(legacy), original.receipt);
assert.equal(sha(read("s22-first/runner.sha256")), original.runner);
assert.equal(
  sha(read("s22-first/controlled/evidence.sha256")),
  original.priorControl,
);
const early = JSON.parse(legacy);
assert.equal(early.build, browser.build);
assert.equal(early.runner, original.runner);
assert.equal(timing.before.runner, original.runner);
assert.equal(
  records(read("s22-first/runner.sha256")).get("tests/fold/microphone.ts"),
  timing.before.runnerFile,
);
assert(
  early.observations.includes("masked review") &&
    early.observations.includes("answer"),
);
assert(early.score === null && !early.recognition_assessed && early.cleaned);
assert(
  original.score === null &&
    !original.recognitionAssessed &&
    original.prompt === "U07",
);
const reviewed = new Map();
for (const kind of ["controlled", "live"]) {
  for (const panel of ["s22"]) {
    const entry = results[kind];
    assert(entry.receipts.length > 0);
    const sets = entry.receipts.map((row) => {
      assert(row.dir.startsWith(kind + "/" + panel) && !reviewed.has(row.dir));
      const checked = inspect(read, row.dir, browser);
      assert.equal(checked.pin, row.pin);
      assert.equal(checked.count, row.count);
      reviewed.set(row.dir, checked);
      return checked;
    });
    if (kind === "controlled") {
      assert.equal(sets.length, 1);
      assert.equal(sets[0].heldMs, entry.heldMs);
      assert.deepEqual(sets[0].frames["11-typed"], entry.keyboardViewport);
    } else {
      const summary = summarize(sets);
      assert.deepEqual(entry.summary, summary);
      assert.equal(summary.completed, 9);
      assert.deepEqual(
        [
          summary.scored,
          summary.exact,
          summary.edits,
          summary.words,
          summary.expected,
          summary.reads,
        ],
        [9, 4, 6, 55, 6, 1],
      );
      assert.equal(entry.checkpoints, 9);
      assert.equal(entry.refreshes, 0);
      assert.deepEqual(
        sets.flatMap((x) => x.steps).filter((s) => s.attempt === 1),
        entry.withinRerun,
      );
      assert.equal(
        entry.checkpoints,
        sets.reduce((n, r) => n + r.checkpoints, 0),
      );
      assert.equal(
        entry.refreshes,
        sets.reduce((n, r) => n + r.refreshes, 0),
      );
      const first = entry.withinRerun.filter((t) => t.id !== "U07" && t.scored);
      assert.deepEqual(entry.acrossSessions, {
        unscored: [
          "U07",
          ...entry.withinRerun
            .filter((t) => t.id !== "U07" && !t.scored)
            .map((t) => t.id),
        ],
        scored: first.length,
        exact: first.filter((s) => s.errors === 0).length,
        edits: first.reduce((n, t) => n + t.errors, 0),
        words: first.reduce((n, t) => n + t.words, 0),
      });
    }
  }
}
const keys = new Set();
for (const pair of pairs) {
  assert.match(pair.key, /^[a-z-0-9]+$/);
  assert(!keys.has(pair.key));
  keys.add(pair.key);
  for (const side of ["left", "right"]) {
    const { dir, frame, size } = pair[side];
    assert(dir.split("/")[1].startsWith("s22"));
    const seen = reviewed.get(dir);
    assert(seen && seen.frames[frame]);
    assert.equal(seen.frames[frame].join(" × "), size);
  }
}
assert.equal(pairs.length, results.comparisons);
console.log(
  reviewed.size,
  "verified physical receipts,",
  [...reviewed.values()].reduce((n, s) => n + s.count, 0),
  "app frames and",
  keys.size,
  "paired comparisons anchored to",
  rev,
);
