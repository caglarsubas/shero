// Offline verification of the recorded UI run. Does not launch the application.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const read = (file) => readFileSync(path.resolve(__dirname, file));
const json = (file) => JSON.parse(read(file));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const result = json("results.json");
const suite = path.resolve(__dirname, "../../../../ai-intelligence/suite");
const root = path.resolve(__dirname, "../../../../../..");
const git = (...args) => execFileSync("git", args, { cwd: root });
assert.match(result.implementation, /^[\da-f]{40}$/);
assert.equal(
  result.cases,
  "91fa8fee57677c67bdad4f94ab46a47dd05372cbf3ef2c164810ffd1ab26db07",
);
assert.equal(
  result.observed,
  "86f980b71283dd1c584cfaf437e2b1b8182db34756a553f9f82270025b1940d7",
);
assert.equal(sha(read(suite + "/cases.json")), result.cases);
assert.equal(sha(read(suite + "/observed.json")), result.observed);
const ids = json(suite + "/cases.json")
  .groups.flatMap((g) => g.cases.flatMap((c) => c.variants.map(([id]) => id)))
  .sort();
assert.equal(new Set(ids).size, 41);
const source = git(
  "ls-tree",
  "-r",
  "--name-only",
  result.implementation,
  "--",
  "apps/web/app",
  "packages",
)
  .toString()
  .trim()
  .split("\n")
  .sort();
const manifest = source
  .map(
    (file) =>
      sha(git("show", result.implementation + ":" + file)) + "  " + file + "\n",
  )
  .join("");
assert.equal(sha(manifest), result.appSource);
const sequence = (group, a, b) =>
  ids.filter(
    (id) => id.startsWith(group) && +id.slice(-2) >= a && +id.slice(-2) <= b,
  );
const qualified = sequence("G2", 1, 6),
  held = [...qualified, ...sequence("G2", 10, 12)];
for (const row of result.runs) {
  assert.deepEqual(row.passed, ids);
  assert.deepEqual(row.missed, []);
  assert.deepEqual(row.untested, []);
  const list = (k, v) => [...(row.checks[k]?.[v] ?? [])].sort();
  for (const [key, value, expected] of [
    ["skipped", true, qualified],
    ["confirm", "UNRESOLVED", held],
    ["privateStatus", 200, held],
    ["previews", 1, sequence("G1", 8, 9)],
    ["saved", true, sequence("G1", 10, 12)],
    ["stale", "STALE", sequence("G3", 14, 15)],
    ["staleTurn", 409, ["G3-02", "G3-05"]],
  ])
    assert.deepEqual(list(key, value), expected, key);
  for (const id of [...sequence("G1", 1, 3), ...sequence("G3", 1, 6)]) {
    assert(list("cancel", true).includes(id));
    assert(list("escape", true).includes(id));
  }
  for (const id of ["G1-04", "G3-01", "G3-04", "G3-07"])
    assert(list("direct", true).includes(id));
  for (const field of ["questionFocus", "tripBounds"]) {
    assert.deepEqual(
      Object.values(row.checks[field]).flat().sort(),
      sequence("G1", 8, 9),
    );
    for (const entry of Object.keys(row.checks[field])) {
      const data = JSON.parse(entry);
      if (field === "questionFocus") assert.notEqual(data[0], "BODY");
      else
        assert(
          data.length === 2 &&
            data.every(
              ([top, bottom]) =>
                top >= 0 && bottom <= row.height && bottom > top,
            ),
        );
    }
  }
  console.log(
    row.engine,
    row.width + " × " + row.height,
    ids.length,
    "scripted paths",
  );
}
for (const [file, hash] of Object.entries(result.screenshots)) {
  const bytes = read(file);
  assert.equal(sha(bytes), hash, file);
  const [engine, width] = file.split("-");
  const run = result.runs.find(
    (r) => r.engine === engine && r.width === +width,
  );
  assert.equal(bytes.toString("ascii", 1, 4), "PNG");
  assert.equal(bytes.readUInt32BE(16), run.width);
  assert.equal(bytes.readUInt32BE(20), run.height);
}
for (const [, href] of read("README.md")
  .toString()
  .matchAll(/\]\(([^)]+)\)/g)) {
  if (!href.startsWith("https://"))
    assert(existsSync(path.resolve(__dirname, href.split("#")[0])), href);
}
console.log(
  source.length,
  "source files and",
  Object.keys(result.screenshots).length,
  "screenshots verified.",
);
