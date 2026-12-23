// Validate the recorded Direct Review runs offline against the published source.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync, existsSync, readdirSync } = require("node:fs");
const path = require("node:path");
const read = (name) => readFileSync(path.join(__dirname, name));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: __dirname });
const r = JSON.parse(read("results.json"));
const rev = "3b925d7986422da7af6fb7f1491363b5951c2ce2";
const engineering = "resources/docs/validation/commute-review/";
const blob = (file) => git("show", rev + ":" + file);
assert.equal(r.implementation, rev);
assert.equal(
  r.base,
  git("rev-parse", rev + "^")
    .toString()
    .trim(),
);
assert.equal(r.latest, "UNS03hGHQon1iD-hcOH3G");
assert.equal(r.independentBuild, "H672BVfkpCDtiI8shmN9T");
assert.equal(r.prior, "3W0uzCAWsf5UVDKnjY1Ku");
assert(
  blob(engineering + "checks.txt")
    .toString()
    .includes(r.latest),
);
const manifest = blob(engineering + "sources.sha256");
assert.equal(sha(manifest), r.changedFilesSha256);
const changed = manifest.toString().trim().split("\n");
assert.equal(changed.length, 7);
for (const line of changed) {
  const [hash, file] = line.split("  ");
  assert.equal(sha(blob(file)), hash, file);
}
const paths = git(
  "ls-tree",
  "-r",
  "--full-tree",
  "--name-only",
  rev,
  "--",
  "apps/web/app",
  "packages",
)
  .toString()
  .trim()
  .split("\n")
  .sort();
assert.equal(paths.length, 213);
assert.equal(
  sha(paths.map((f) => sha(blob(f)) + "  " + f + "\n").join("")),
  r.applicationSha256,
);
console.log(
  "Matched the 213 application files and all seven changed source and test paths on",
  rev,
);

const primary = ["webkit-320", "chromium-384", "webkit-402", "chromium-749"];
const repeat = ["chromium-320", "webkit-384", "chromium-402", "webkit-749"];
const heights = { 320: 568, 384: 749, 402: 874, 749: 820 };
const formerlyFailed = ["double", "period", "curly", "preface", "closing"];
const ids = [
  "named",
  "retry",
  "explicit",
  "old",
  "double",
  "period",
  "curly",
  "straight",
  "preface",
  "closing",
  "combined",
  "conjunction",
  "exclamation",
  "semicolon",
  "comma",
  "bare",
];
assert.deepEqual(Object.keys(r.prompts), ids);
assert.equal(r.prompts.bare, "Make that 20 minutes.");
assert.deepEqual(
  r.baseline.map((g) => g.layout),
  primary,
);
for (const { checks } of r.baseline) {
  assert.deepEqual(
    checks.map((c) => c.id),
    formerlyFailed,
  );
  for (const c of checks) {
    assert.equal(c.requestsBeforeChoice, 1);
    assert.equal(c.previewType, "date");
    assert.equal(c.tabs, 11);
    assert(c.directCancel && c.writes === 0);
  }
}
assert.deepEqual(
  r.rows.map((g) => g.layout),
  primary,
);
assert.deepEqual(
  r.extra.map((g) => g.layout),
  repeat,
);
let count = 0,
  questions = 0;
for (const { layout, checks, formerMisses } of [...r.rows, ...r.extra]) {
  const width = Number(layout.split("-")[1]);
  const full = primary.includes(layout);
  if (full) assert.deepEqual(formerMisses, formerlyFailed);
  assert.deepEqual(
    checks.map((c) => c.id),
    full ? ids : ["retry", "curly"],
  );
  for (const c of checks) {
    const id = c.id,
      where = layout + " " + id;
    assert(!c.error, where);
    assert.deepEqual(c.misses, [], where);
    assert.deepEqual(c.steps, [
      { label: "first", kind: "answer", router: "local", save: false },
    ]);
    assert(c.calls === 0 && c.writes === 0 && c.directCancel, where);
    assert.equal(c.destination, "#memory");
    assert.equal(c.tabs, 1);
    const [x, y, right, bottom, style, thickness] = c.ring;
    assert(
      x >= 0 &&
        y >= 0 &&
        x < right &&
        right <= width &&
        y < bottom &&
        bottom <= heights[width],
      where,
    );
    assert(style === "solid" && thickness === "3px", where);
    assert(c.labelVisible && c.headingVisible && c.confirmVisible, where);
    assert.equal(c.restore, "Your example");
    assert.equal(
      c.previewType,
      id === "named" || id === "retry" ? "private" : "date",
    );
    if (id === "retry") {
      assert.deepEqual(c.retryFit, [true, true, true, true, true]);
      assert(c.helpVisible && c.dateOption === "Travel for dates", where);
      assert.deepEqual(c.previews, [
        "Change my commute.",
        "My commute is 20 minutes.",
      ]);
    } else {
      // The number-only reply becomes a date sentence only after an explicit choice.
      assert.deepEqual(
        c.previews,
        [r.prompts[id === "bare" ? "old" : id]],
        where,
      );
      if (id !== "named" && id !== "explicit") {
        assert(c.choicesFit && c.questionCount === 1, where);
        assert.equal(c.requestsBeforeChoice, 0, where);
        assert.equal(c.afterCommute, 0, where);
        questions++;
      }
    }
    count++;
  }
}
assert.equal(count, 72);
assert.equal(questions, 56);
console.log(
  "72/72 browser observations verified, including 56 ambiguous inputs. All previews canceled. Zero writes.",
);

const doc = read("README.md").toString();
function checkImage(bytes, hash, width, file) {
  assert.equal(sha(bytes), hash, file);
  assert.equal(bytes.readUInt32BE(16), width, file);
  assert.equal(bytes.readUInt32BE(20), heights[width], file);
}
assert.deepEqual(
  readdirSync(__dirname)
    .filter((f) => f.endsWith(".png"))
    .sort(),
  Object.keys(r.screens).sort(),
);
assert.equal(Object.keys(r.screens).length, 48);
for (const [file, hash] of Object.entries(r.screens)) {
  assert(doc.includes("(" + file + ")"), file);
  checkImage(read(file), hash, Number(file.split("-")[1]), file);
}
assert.equal(Object.keys(r.engineering).length, 16);
for (const layout of primary) {
  const [engine, width] = layout.split("-");
  for (const kind of ["private", "date", "recovery", "which-trip"]) {
    const file =
      engine + "/" + width + "x" + heights[width] + "-" + kind + ".png";
    checkImage(
      blob(engineering + file),
      r.engineering[file],
      Number(width),
      file,
    );
  }
}
for (const [, href] of doc.matchAll(/\]\(([^)]+)\)/g)) {
  if (!href.startsWith("https://"))
    assert(existsSync(path.resolve(__dirname, href)), href);
}
console.log(
  "48 independent captures, 16 engineering captures and report links verified.",
);
