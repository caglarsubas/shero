// Check the recorded review against the exact implementation and archived evidence.
// This is an offline audit. It never starts the app or accesses a phone.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const review = require("./results.json");
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  cwd: __dirname,
  encoding: "utf8",
}).trim();
const git = (...args) =>
  execFileSync("git", args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const rev = "2e7cc29cf71988f4097cef0d7d164fb5f635588a";
const base = "resources/docs/validation/travel-unchanged/";
const blob = (file) => git("show", rev + ":" + file);
const manifest = (files, read) =>
  sha(files.map((f) => sha(read(f)) + "  " + f + "\n").join(""));
function evidence(file) {
  const published = blob(base + file);
  assert.equal(
    sha(fs.readFileSync(path.join(root, base, file))),
    sha(published),
    file,
  );
  return published;
}
assert.equal(review.implementation, rev);
assert.equal(review.physicalBuild, "AxhIZpoPkzEON3x9tevXF");
assert.equal(review.browserBuild, "U8o0bqxeQxciu_p2ZUvj5");
assert.equal(String(evidence("BUILD_ID")).trim(), review.physicalBuild);
assert.equal(sha(evidence("app.sha256")), review.manifestSha256);
assert.equal(review.sourceFiles.length, 10);
assert.equal(manifest(review.sourceFiles, blob), review.manifestSha256);
for (const [dirs, count, digest] of [
  [["apps/web/app", "packages"], 214, review.sourceSha256],
  [["apps/web/public"], 28, review.publicSha256],
]) {
  const files = String(git("ls-tree", "-r", "--name-only", rev, "--", ...dirs))
    .trim()
    .split("\n")
    .sort();
  assert.equal(files.length, count);
  assert.equal(manifest(files, blob), digest);
}
assert.equal(
  sha(blob("apps/web/public/voice/travel_edit.mp3")),
  review.sampleSha256,
);
for (const [file, h] of Object.entries(review.images))
  assert.equal(
    sha(fs.readFileSync(path.join(__dirname, "comparison", file))),
    h,
  );
assert.equal(
  sha(evidence("prior-inner/19-edited.png")),
  review.clipBefore.imageSha256,
);
assert.deepEqual(review.prior.askSave, [1, 1]);
assert.deepEqual(review.prior.confirm, [1, 1]);
assert(review.clipBefore.inner.bottomClearance.travel.Ask < 0);
const { trip, focus, speech } = review.sharedOutcomes;
assert.deepEqual(
  trip.ask.steps.map((t) => [t.kind, t.save]),
  [
    ["answer", 0],
    ["answer", 0],
    ["draft", 1],
  ],
);
for (const id of ["ask", "typed", "voice", "disabled", "interrupt"]) {
  const t = trip[id];
  assert(t.intact >= 4 && t.canceled && t.confirms === 0);
  if (!["ask", "interrupt"].includes(id)) assert.equal(t.noChangeResponses, 2);
}
assert.equal(trip.voice.transcripts, 1);
assert.equal(trip.interrupt.transcripts, 0);
assert(
  trip.voice.events.includes("ended") &&
    !trip.interrupt.events.includes("ended"),
);
for (const id of ["date", "private"]) {
  assert.deepEqual(trip[id].saved, {
    changed: id,
    revisionDelta: 1,
    matching: id === "private",
  });
  assert.equal(trip[id].confirms, 1);
}
assert.deepEqual(
  focus.map((x) => x.outcome),
  [
    "selector",
    "selector",
    "close retained focus",
    "typing retained focus and draft",
    "dialog stayed closed",
  ],
);
assert(focus.every((f) => !f.posts && f.unchanged));
const seq = {
  D02: ["answer", "draft"],
  R01: ["answer", "clarify", "decision"],
  R07: ["unavailable"],
  R08: ["unavailable"],
  R09: ["answer"],
  R11: ["unavailable", "unavailable"],
  "G3-09": ["answer"],
};
let perLayout = focus.length + Object.keys(trip).length;
for (const [method, cases] of Object.entries(speech)) {
  assert.deepEqual(
    Object.keys(cases),
    method === "retry" ? Object.keys(seq) : ["D02", "R01", "G3-09"],
  );
  for (const [id, c] of Object.entries(cases)) {
    perLayout++;
    assert.deepEqual(c.sequence, seq[id]);
    assert.equal(c.writes, 0);
    if (id === "R11") {
      assert.equal(c.calls, 0);
      continue;
    }
    assert(c.initialBlocked && c.cosmeticBlocked && c.heard !== c.corrected);
    assert.equal(c.pickerTabs, 0);
    assert.equal(c.tabsToEdit, 1);
    assert.equal(c.seenBefore, 0);
    assert.deepEqual(c.inputModes, [method === "type" ? "text" : "voice"]);
    assert.equal(c.calls, 1);
    if (method === "retry") assert.equal(c.retryTabs, 0);
    if (method === "exit")
      assert.equal(c.discarded, id === "R01" ? "escape" : "cancel");
    if (method === "type") assert.equal(c.discarded, "type");
    if (id === "R09") assert(c.revoked && c.stale === "STALE");
    if (["R07", "R08"].includes(id)) assert(c.examples);
    if (id === "G3-09") {
      assert.equal(c.heard, "Is my jog invisible?");
      assert.equal(c.corrected, "Is my jogging visible?");
    }
  }
}
assert.equal(perLayout, 25);
let checks = 0;
for (const spec of [
  "chromium-411",
  "chromium-749",
  "webkit-320",
  "webkit-402",
]) {
  const prior = review.focusBefore.extraTabs[spec],
    layout = review.layouts[spec];
  assert.equal(prior.start, spec.startsWith("webkit") ? 11 : 10);
  assert.equal(prior.retry, 8);
  assert.equal(Object.keys(layout.receipts).length, 5);
  checks += perLayout;
  if (spec.startsWith("chromium")) {
    const frames = layout.shrink.bottomClearance;
    assert.deepEqual(Object.keys(frames), [
      "travel",
      "jogging",
      "visibility",
      "direct",
      "direct-retry",
    ]);
    for (const bounds of Object.values(frames))
      assert(Object.values(bounds).every((v) => v > 0));
    checks += 4;
  }
}
assert.equal(checks, 108);
for (const [panel, width, height, short, posture] of [
  ["cover", 411, 869, 543, "CLOSED"],
  ["inner", 749, 750, 428, "OPENED"],
]) {
  const summary = review.physical[panel],
    read = (file) => evidence(panel + "/" + file);
  const bytes = read("run.json"),
    r = JSON.parse(bytes);
  assert.equal(sha(bytes), summary.receiptSha256);
  assert.equal(r.build, review.physicalBuild);
  assert.equal(r.finished, summary.finished);
  assert.equal(r.mode, "--trips-" + panel);
  assert(r.synthetic && r.checks.length === 7 && r.captures.length === 24);
  assert(
    r.captures.every(
      (f) =>
        f.width === width &&
        [height, short].includes(f.height) &&
        f.posture === posture &&
        f.overflow === 0 &&
        f.overrideActive === false,
    ),
  );
  assert.equal(
    manifest(
      r.captures.map((f) => f.name + ".png"),
      read,
    ),
    summary.imagesSha256,
  );
  for (const name of ["03-keyboard", "04-retry", "19-edited"]) {
    const cap = r.captures.find((f) => f.name === name);
    assert(cap.imeVisible && cap.height === short);
    const bounds = r.observations.find((t) => t.frame === name).bounds;
    assert.deepEqual(
      bounds.map((b) => b.label),
      name === "19-edited"
        ? ["field", "Retry", "Type instead", "Cancel", "Ask"]
        : ["field", "Preview changes", "Cancel"],
    );
    for (const b of bounds) {
      assert(
        b.inside && b.hit && b.above >= 0 && b.below > 0 && b.height >= 44,
      );
      assert.equal(+b.below.toFixed(1), summary.clearance[name][b.label]);
    }
  }
  const frames = r.observations.filter((o) => o.name);
  const at = (name) => frames.find((o) => o.name === name);
  assert(frames.every((f) => f.unexpected === 0));
  assert.equal(at("08-which-trip").previews, at("07-played").previews);
  assert.equal(
    at("11-ambiguous").previews,
    at("10-interrupted-clear").previews,
  );
  assert.equal(at("17-uncertain").asks, at("16-ask-twenty").asks);
  assert.equal(at("19-edited").asks, at("17-uncertain").asks);
  assert.equal(at("20-corrected").asks, at("19-edited").asks + 1);
  assert.equal(at("07-played").voiceTranscripts, 1);
  assert.equal(at("20-corrected").voiceTranscripts, 1);
  const media = r.observations.find((o) => o.media).media;
  const ended = media.filter((m) => m.event === "ended");
  assert.equal(ended.length, 1);
  assert(
    ended[0].trusted &&
      !ended[0].muted &&
      ended[0].n === 1 &&
      ended[0].time === 1741,
  );
  assert(
    media.some((m) => m.n === 2 && m.event === "pause" && m.time < m.duration),
  );
}
const sim = (file) => evidence("ios-simulator/" + file);
const bytes = sim("run.json"),
  ios = JSON.parse(bytes);
assert.equal(sha(bytes), review.simulator.receiptSha256);
assert.equal(ios.build, review.physicalBuild);
assert(
  ios.checks.length === 4 && ios.synthetic && ios.browser.includes("Simulator"),
);
assert.equal(
  manifest(
    ios.captures.map((f) => f.file),
    sim,
  ),
  review.simulator.imagesSha256,
);
console.log(
  "Review verified · 214 source files · 28 assets · 108 browser scenarios · 48 Fold7 captures · 4 Safari simulator captures",
);
