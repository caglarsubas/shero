// Offline evidence audit. Does not run inference, contact a device or record audio.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const report = require("./results.json");
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  cwd: __dirname,
  encoding: "utf8",
}).trim();
const evidence = "resources/docs/validation/voice-route/";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (file) => fs.readFileSync(path.join(root, file));
const git = (...args) =>
  execFileSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const commit = report.implementation;
assert.match(commit, /^[0-9a-f]{40}$/);
git("merge-base", "--is-ancestor", commit, "HEAD");
const tree = new Map(
  git("ls-tree", "-r", "-z", commit, "--", evidence)
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const [mode, file] = line.split("\t");
      return [file, mode.split(" ")[2]];
    }),
);
const source = (f) => {
  const full = evidence + f;
  const bytes = read(full);
  const object = createHash("sha1")
    .update("blob " + bytes.length + "\0")
    .update(bytes)
    .digest("hex");
  assert.equal(object, tree.get(full), full);
  return bytes;
};
const versions = report.versions;
const manifests = {};
for (const [key, folder] of [
  ["final", ""],
  ["prior", "playback/"],
]) {
  assert.equal(
    source(folder + "BUILD_ID")
      .toString()
      .trim(),
    versions[key],
  );
  const manifest = source(folder + "app.sha256");
  assert.equal(sha(manifest), report.scope[key].manifest);
  const expected = Object.fromEntries(
    manifest
      .toString()
      .trim()
      .split("\n")
      .map((line) => line.split("  ").reverse()),
  );
  assert.equal(Object.keys(expected).length, 225);
  manifests[key] = expected;
}
const changed = "apps/web/app/ask-voice.tsx";
assert.deepEqual(
  Object.keys(manifests.final).filter(
    (f) => manifests.final[f] !== manifests.prior[f],
  ),
  [changed],
);
const current = git("show", commit + ":" + changed).toString();
assert.equal(sha(current), manifests.final[changed]);
assert.equal(
  sha(
    current.replace(
      "I can’t check this by voice. Type your question instead.",
      "Type this request instead. Voice only checks visibility.",
    ),
  ),
  manifests.prior[changed],
);
const decoder = "resources/docs/ai-intelligence/live/route-marker/decoder.py";
assert.equal(sha(git("show", commit + ":" + decoder)), report.decoder);
assert.equal(manifests.final[decoder], report.decoder);
const replay = JSON.parse(source("replay.json"));
assert.equal(replay.build, versions.final);
assert.equal(replay.first_build, versions.prior);
assert.equal(replay.service_sha256, report.service.sha256);
assert.equal(replay.decoder_sha256, report.decoder);
assert(replay.synthetic && !replay.microphone);
for (const key of ["gb", "us", "text"]) {
  const sample = replay.inputs[key];
  const rows = sample.application_replay;
  assert.equal(new Set(rows.case_ids).size, 79);
  assert.equal(rows.matched, 79);
  assert.deepEqual(rows.failures, []);
  assert.deepEqual(rows.changed_dispatch, []);
  for (const test of [sample.control, sample.live]) {
    assert(
      test.passed === 79 && test.total === 79 && test.matching_rows === 79,
    );
    assert.deepEqual(test.failures, []);
    assert.deepEqual(test.changed, []);
    assert.deepEqual(test.dispatch_changes, []);
  }
  assert.deepEqual(report.service.scores[key], [
    sample.control.passed,
    sample.live.passed,
  ]);
}
const sets = {};
for (const key of ["prior", "final", "playback"]) {
  const scope = report.scope[key];
  const isPlayback = key === "playback";
  const final = key === "final";
  assert.equal(scope.build, final ? versions.final : versions.prior);
  const mode = isPlayback ? "trips" : "speech";
  sets[key] = {};
  for (const panel of ["cover", "inner"]) {
    const item = scope.panels[panel];
    const folder = item.directory + "/";
    const receipt = source(folder + "run.json");
    assert.equal(sha(receipt), item.receipt);
    const run = JSON.parse(receipt);
    assert.equal(run.build, scope.build);
    assert.equal(run.mode, "--" + mode + "-" + panel);
    assert.equal(run.checks.length, item.checks);
    assert.equal(item.checks, isPlayback ? 7 : final ? 19 : 11);
    assert.equal(run.captures.length, item.pictures);
    assert.equal(item.pictures, isPlayback ? 24 : final ? 26 : 18);
    const hashes = {};
    for (const c of run.captures) {
      assert(!c.overrideActive && !c.overflow);
      assert.equal(c.width, panel === "cover" ? 411 : 749);
      assert.equal(c.posture, panel === "cover" ? "CLOSED" : "OPENED");
      const f = c.name + ".png";
      hashes[f] = sha(source(folder + f));
    }
    assert.equal(Object.keys(hashes).length, item.pictures);
    assert.equal(
      sha(
        Object.keys(hashes)
          .sort()
          .map((f) => f + " " + hashes[f])
          .join("\n"),
      ),
      item.photoSet,
    );
    sets[key][panel] = hashes;
    if (isPlayback) {
      const bounds = run.observations.find(
        (x) => x.frame === "19-edited",
      ).bounds;
      assert(
        bounds.length === 5 &&
          bounds.every((b) => b.inside && b.hit && b.below > 0),
      );
      assert.equal(
        +Math.min(...bounds.map((b) => b.below)).toFixed(1),
        item.keyboardClearance,
      );
      const media = run.observations.find((x) => x.media).media;
      assert(
        media.some(
          (e) =>
            e.n === 1 &&
            e.event === "ended" &&
            e.trusted &&
            !e.muted &&
            e.time === e.duration,
        ),
      );
      assert(
        media.some(
          (e) =>
            e.n === 2 &&
            e.event === "pause" &&
            e.trusted &&
            e.time < e.duration,
        ),
      );
      assert(!media.some((e) => e.n === 2 && e.event === "ended"));
      assert(
        run.observations.some(
          (e) => e.frame === "07-played" && e.mediaOutput === "speaker",
        ),
      );
    } else {
      const rows = run.observations.filter((x) => x.voice);
      const allowed = ["U07", "U08", "U48"];
      const outside = final ? ["U03", "U53", "U54", "U56"] : [];
      assert.equal(rows.length, final ? 18 : 10);
      for (const voice of ["gb", "us"]) {
        for (const code of [...allowed, ...outside, "U12", "U13"]) {
          const entry = rows.find((x) => x.id === code && x.voice === voice);
          assert(entry && !entry.edited);
          assert.equal(entry.heard, replay.inputs[voice].raw_examples[code]);
          if (allowed.includes(code)) {
            assert(
              entry.askedOnce &&
                entry.preApprovalLookups === 0 &&
                entry.router === "engine",
            );
          } else {
            assert(entry.lookups === 0 && !entry.rawMarkerSent);
            assert.equal(
              entry.state,
              code === "U12"
                ? "private"
                : code === "U13"
                  ? "change"
                  : "outside",
            );
            if (code === "U12") assert(/\broute x\b/i.test(entry.heard));
          }
        }
      }
      const last = run.observations.at(-1);
      assert(last.lookups === 6 && last.unchanged && last.otherWrites === 0);
      if (final) {
        const prior = sets.prior[panel];
        assert.equal(
          Object.keys(prior).filter((f) => prior[f] === hashes[f]).length,
          18,
        );
        assert.equal(item.identicalToPrior, 18);
      }
    }
  }
}
for (const [img, hash] of Object.entries(report.images)) {
  assert.equal(
    sha(fs.readFileSync(path.join(__dirname, "browser", img))),
    hash,
  );
}
for (const r of Object.values(report.browser)) {
  assert.equal(
    r.final.rendered,
    "I can’t check this by voice. Type your question instead. Nothing has been sent.",
  );
  assert.equal(r.earlier.recovery, 18);
  assert.equal(r.earlier.guard, 10);
  for (const row of r.runs) {
    const final = row.version === "final";
    assert.equal(row.observations.length, final ? 20 : 34);
    const allowed = row.observations.filter((x) => x[4]);
    assert.equal(allowed.length, final ? 6 : 16);
    for (const x of row.observations) {
      assert(x[6] > 0);
      assert.equal(x[5], x[4] ? 1 : 0);
      assert.equal(x[4], x[3] === "read");
      assert.equal(x[4], x[7] === "submitted");
    }
    if (final)
      assert.equal(
        row.observations.filter((x) => x[3] === "outside").length,
        8,
      );
  }
}
assert.equal(
  Object.values(report.independentAudio).reduce((n, s) => n + s.passed, 0),
  98,
);
for (const row of Object.values(report.independentAudio))
  assert.equal(row.passed, row.total);
assert.equal(Object.keys(report.service.scores).length, 3);
for (const pair of Object.values(report.service.scores))
  assert.deepEqual(pair, [79, 79]);
console.log(
  "Verified 136 physical frames, six receipts, keyboard records, browser comparisons and both build identities.",
);
