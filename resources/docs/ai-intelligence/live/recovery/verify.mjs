// Verify saved records without contacting any provider or starting a database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { baseline, expected, hash, read } from "../inputs.mjs";
import {
  fixedService,
  inputs,
  misses,
  scratch,
  prompts,
  recognized,
} from "./fixed.mjs";

const load = (f) => JSON.parse(read("live/recovery/" + f + ".json"));
const first = JSON.parse(read("live/results.json"));
const pre = load("before");
const post =
  process.argv[2] === "--scratch"
    ? JSON.parse(readFileSync(join(scratch, "after.json"), "utf8"))
    : load("after");
const ids = expected.map((r) => r.id),
  six = misses.map((m) => m.id);
const check = (a, b, why) => assert.deepEqual(a, b, why);
const calls = (r, total) => {
  const all = Object.values(r.calls_by_case).flat();
  check([all.length, r.attempts, r.correct], [total, total, total]);
  for (const [s, label, intent, ms] of all) {
    assert(
      s === "200" &&
        label === intent &&
        ["travel_visibility", "running_visibility"].includes(intent),
    );
    assert(Number.isInteger(ms) && ms >= 0);
  }
};
for (const [record, scope] of [
  [pre, "before"],
  [post, "after"],
]) {
  check(record.scope, scope);
  check(record.classifier, "ministral-3:8b");
  check(record.case_ids, ids);
  assert(ids.length === 79 && new Set(ids).size === 79);
  check(
    record.application_sha256,
    scope === "after" ? fixedService : baseline.source.application_sha256,
  );
  check(record.baseline_sha256, hash(read("verification/77169ac.json")));
  check(record.original_comparison_sha256, hash(read("live/results.json")));
  check(
    Object.keys(record.cohorts),
    scope === "before"
      ? ["text", "us", "gb"]
      : ["text", "us", "gb", "corrected"],
  );
  for (const [name, c] of Object.entries(record.cohorts)) {
    const raw = name === "gb",
      ref = first.cohorts[name === "corrected" ? "text" : name].live;
    const a = c.live;
    for (const run of [c.offline, a])
      assert(Date.parse(run.start) <= Date.parse(run.finish));
    if (inputs[name]) check(c.input_sha256, inputs[name].sha256);
    check(a.failures, ref.failures, name);
    check(c.offline.failures, a.failures);
    check(
      [c.offline.passed, a.passed, a.conversation, a.direct_review],
      raw ? [73, 73, 56, 17] : [79, 79, 62, 17],
    );
    check(a.changed_from_frozen, raw ? six : []);
    check(c.reference_cohort, name === "corrected" ? "gb" : name);
    check(a.regressions_vs_reference, []);
    check(a.recovered_vs_reference, name === "corrected" ? six : []);
    check(a.failures_added_by_live, []);
    check(a.simulated_faults, ref.injected_fault_ids);
    check(a.probes.local_kept, 6);
    check(a.probes.failed, ref.probes.failures);
    calls(a.primary, raw ? 15 : 19);
    calls(a.probes, raw ? 4 : 7);
    for (const [group, previous] of [
      [a.primary, ref.classifier],
      [a.probes, ref.probes.classifier],
    ]) {
      const distribution = Object.fromEntries(
        [...new Set(previous.log.map((x) => x.id))].map((id) => [
          id,
          previous.log.filter((x) => x.id === id).map((x) => x.expected),
        ]),
      );
      check(
        Object.fromEntries(
          Object.entries(group.calls_by_case).map(([id, v]) => [
            id,
            v.map((call) => call[2]),
          ]),
        ),
        distribution,
      );
    }
    check(Object.keys(c.affected), six);
    if (raw)
      assert(
        Object.values(c.affected).every((v) => !v.actual && v.attempts === 0),
      );
  }
  check(record.boundaries.length, 9);
  check(record.boundaries.slice(2), first.boundaries.slice(2));
  check(
    record.edits.map((r) => r.entry),
    ["typed", "scripted", "ask", "clarified", "older_preview", "actual_change"],
  );
  const real = record.edits.at(-1);
  check(real.status, ["SAVED", "SAVED"]);
  assert(
    real.minutes === 20 &&
      real.revision_delta === 1 &&
      !real.matching_on &&
      real.commute_kept &&
      real.second_state_kept,
  );
}
check(pre.revision, "81159fb26426d251f930b2b2ac31b0403cd70c30");
check(pre.boundaries, first.boundaries);
for (const r of pre.edits.slice(0, 2))
  check(r.status, ["PREVIEW_OFFERED", "PREVIEW_OFFERED"]);
for (const r of pre.edits.slice(2, 4))
  check(r.status, ["ACTION_OFFERED", "ACTION_OFFERED"]);
check(pre.edits[4].status, ["APPLIED", "STALE"]);
assert(!pre.edits[4].matching_on && pre.edits[4].revision_delta === 1);
for (const r of post.boundaries.slice(0, 2))
  assert(r.code === "TRAVEL_UNCHANGED" && r.unchanged);
for (const r of post.edits.slice(0, 5)) {
  const code =
    r.entry === "older_preview"
      ? "STALE"
      : ["ask", "clarified"].includes(r.entry)
        ? "ALREADY_SET"
        : "TRAVEL_UNCHANGED";
  check(r.status, [code, code]);
  assert(
    r.initial_state_kept &&
      r.second_state_kept &&
      r.profile_kept &&
      r.revision_delta === 0 &&
      r.matching_on &&
      r.commute_kept &&
      r.minutes === 30,
  );
}
const ui = post.component;
const revised = recognized("gb");
for (const { u } of misses) revised[u] = prompts[u];
check(hash(JSON.stringify(revised)), post.cohorts.corrected.input_sha256);
check(
  ui.component_sha256,
  "5160fc6cd86b14be1f37cc33531ff961164008cd673a0778d839ba214d58d599",
);
const reviewedFiles = Object.entries(post.files).filter(
  ([name]) => name !== "scripts/ask_isolated.py",
);
check(reviewedFiles.length, 10);
check(
  hash(reviewedFiles.map(([path, sha]) => sha + "  " + path + "\n").join("")),
  "de1fc6843411424fb26a29700d81ff6dd51ce45b0361dd816cff8f2b7c281e43",
);
check(
  post.files["scripts/ask_isolated.py"],
  "c376298635813e8e76ffbb13da66ff624394381b35cab05c040094994cda09e4",
);
check(ui.selector_focus, { start: 10, retry: 1 });
check(ui.bounds.length, 10);
for (const [width, height] of [
  [411, 543],
  [749, 428],
]) {
  const measured = ui.bounds.filter(
    (v) => v.width === width && v.height === height,
  );
  check([...new Set(measured.map((v) => v.u))].sort(), ["U07", "U08", "U48"]);
  assert(measured.every((v) => v.bottom > 0 && v.bottom <= height));
}
check(
  ui.explicit_edits.map(({ id, u }) => ({ id, u })),
  misses,
);
assert(
  ui.explicit_edits.every(
    (r) => r.before === 0 && r.after === 1 && r.reviewed && r.mode === "voice",
  ),
);
check(
  ui.other.map((x) => x.action),
  ["Cancel", "Retry", "Type instead", "voice withdrawal"],
);
assert(ui.other.every((r) => r.cleared && !r.sends));
const recovered = post.cohorts.corrected.affected;
for (const id of ["R07", "R08"]) {
  check(recovered[id].attempts, 1);
  check(recovered[id].actual, 0);
  check(recovered[id].steps, ["fallback unavailable"]);
}
for (const id of ["G3-09", "D02", "R01", "R09"]) {
  check(recovered[id].attempts, 1);
  check(recovered[id].actual, 1);
  check(recovered[id].steps, expected.find((r) => r.id === id).steps);
}
check(recovered.R09.steps.at(-1), "stale");
check(post.cohorts.text.affected, recovered);
for (const [p, digest] of Object.entries(post.files)) {
  assert(/^[a-z0-9./_-]+$/i.test(p) && !p.includes(".."));
  assert(/^[0-9a-f]{40}$/.test(post.revision));
  check(
    hash(execFileSync("git", ["show", post.revision + ":" + p])),
    digest,
    p,
  );
}
// Cross-check Developer's physical receipts on the same revision. This reads
// published records only. It never opens a connection to a phone.
const evidence = "resources/docs/validation/travel-unchanged/";
const blob = (p) =>
  execFileSync("git", ["show", post.revision + ":" + evidence + p]);
const design = JSON.parse(
  execFileSync("git", [
    "show",
    post.revision +
      ":resources/docs/mobile-design/assistant/review/interaction/recovery/results.json",
  ]),
);
check(design.implementation, "2e7cc29cf71988f4097cef0d7d164fb5f635588a");
check(design.physicalBuild, "AxhIZpoPkzEON3x9tevXF");
check(design.manifestSha256, hash(blob("app.sha256")));
check(design.clipBefore.imageSha256, hash(blob("prior-inner/19-edited.png")));
const manifest = new Map(
  blob("evidence.sha256")
    .toString()
    .trim()
    .split("\n")
    .map((line) => line.split("  ").reverse()),
);
check(blob("BUILD_ID").toString().trim(), "AxhIZpoPkzEON3x9tevXF");
check(
  blob("app.sha256").toString(),
  reviewedFiles.map(([path, sha]) => sha + "  " + path + "\n").join(""),
);
for (const [panel, posture, width] of [
  ["cover", "CLOSED", 411],
  ["inner", "OPENED", 749],
]) {
  const path = evidence + panel;
  const bytes = blob(panel + "/run.json");
  check(hash(bytes), manifest.get(panel + "/run.json"));
  check(hash(bytes), design.physical[panel].receiptSha256);
  const r = JSON.parse(bytes);
  check(r.captures.length, design.physical[panel].frames);
  check(r.checks.length, design.physical[panel].checks);
  check(r.build, "AxhIZpoPkzEON3x9tevXF");
  assert(r.synthetic && r.checks.length === 7 && r.captures.length === 24);
  check(new Set(r.captures.map((c) => c.name)).size, 24);
  const names = execFileSync(
    "git",
    ["ls-tree", "--name-only", post.revision + ":" + path],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n");
  for (const c of r.captures) {
    check(
      [c.posture, c.width, c.overflow, c.overrideActive],
      [posture, width, 0, false],
    );
    assert(names.includes(c.name + ".png"));
    const png = panel + "/" + c.name + ".png";
    check(hash(blob(png)), manifest.get(png), png);
  }
  const obs = r.observations.filter((o) => o.name);
  for (const frame of ["03-keyboard", "04-retry", "19-edited"]) {
    const { bounds } = r.observations.find((o) => o.frame === frame);
    check(
      bounds.map((b) => b.label),
      frame === "19-edited"
        ? ["field", "Retry", "Type instead", "Cancel", "Ask"]
        : ["field", "Preview changes", "Cancel"],
    );
    assert(
      bounds.every((b) => b.inside && b.hit && b.above >= 0 && b.below >= 0),
    );
    check(
      Object.fromEntries(
        bounds.map((b) => [b.label, Number(b.below.toFixed(1))]),
      ),
      design.physical[panel].clearance[frame],
    );
  }
  check(
    obs.map((o) => o.name),
    r.captures.map((c) => c.name),
  );
  assert(obs.every((o) => !o.unexpected));
  check(
    obs.slice(-6).map((o) => o.asks),
    [3, 3, 3, 3, 3, 4],
  );
  assert(
    obs.slice(-6).every((o) => o.previews === 5 && o.voiceTranscripts === 1),
  );
  const media = r.observations.find((o) => o.media).media;
  check(
    media.filter((e) => e.trusted && e.event === "playing").map((e) => e.n),
    [1, 2],
  );
  check(
    media.filter((e) => e.trusted && e.event === "ended").map((e) => e.n),
    [1],
  );
  assert(media.some((e) => e.trusted && e.event === "pause" && e.n === 2));
}
console.log(
  "Verified 79/79 typed, 79/79 Samantha, 73/79 raw Daniel, 79/79 corrected Daniel. All six recovered, zero regressions. Separate edit, consent and withdrawal checks passed.",
);
