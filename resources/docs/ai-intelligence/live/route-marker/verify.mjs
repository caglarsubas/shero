// Check the saved unedited replay or a fresh isolated run without inference.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expected, utterances, hash, read, table } from "../inputs.mjs";
import { fixedService, scratch, misses } from "../recovery/fixed.mjs";
const get = (name) => readFileSync(join(import.meta.dirname, name));
const fresh = process.argv[2] === "--scratch";
assert.equal(process.argv.length, fresh ? 3 : 2);
const data = JSON.parse(
  fresh
    ? readFileSync(join(scratch, "route-marker.json"))
    : get("results.json"),
);
const eq = (a, b, why) => assert.deepEqual(a, b, why);
const past = read("live/first-pass/duration-guard/results.json");
eq(
  hash(past),
  "a7f1628356cc8924f69a58415777479f86a6e1bdcd683127169931d72a8a42f4",
);
const old = JSON.parse(past);
const audio = read("live/first-pass/audio.json");
eq(hash(audio), old.audio_manifest_sha256);
eq(data.audio_manifest_sha256, hash(audio));
eq(data.prior_sha256, hash(past));
eq(data.revision, old.revision);
eq(
  data.decoder_sha256,
  "09cebedf91dbedc9a9322a534d05780ee0df6d9582236a7d82b48753f15d2d1e",
);
eq(hash(get("decoder.py")), data.decoder_sha256);
eq(data.baseline_sha256, hash(read("verification/77169ac.json")));
eq(data.service_sha256, fixedService);
eq(data.model, "ministral-3:8b");
for (const s of ["measure.py", "checks.py", "score.mjs"])
  eq(hash(get(s)), data.replay_scripts[s]);
const ids = expected.map((r) => r.id);
eq(new Set(ids).size, 79);
eq(data.case_ids, ids);
eq(data.case_ids, old.case_ids);
eq(data.boundaries_unchanged, 9);
eq(data.edits_unchanged, 6);
const words = (s) => s.toLowerCase().match(/[a-z0-9']+/g);
const original = Object.fromEntries(utterances.map((u) => [u.id, u.text]));
eq(Object.keys(original).length, 65);
const six = misses.map((m) => m.id);
eq(Object.keys(data.inputs), ["gb", "us", "text"]);
for (const [source, row] of Object.entries(data.inputs)) {
  const speech = source !== "text";
  const previous = old.inputs[source];
  eq(row.targeted, previous.targeted);
  if (speech) {
    const r = row.recognition;
    eq([r.clips, r.turns, r.reference_words, r.word_edits], [65, 140, 310, 0]);
    eq(r.pcm_sha256, JSON.parse(audio).clips[source].stimulus_sha256);
    eq(r.word_errors, {});
    eq(r.new_misses, []);
    eq(r.fixed_words, source === "gb" ? ["U12"] : []);
    eq(r.raw_changes, ["U12"]);
    const before = { ...original, ...previous.recognition.raw_differences };
    const heard = { ...original, ...r.raw_differences };
    eq(Object.keys(heard), Object.keys(original));
    eq(hash(JSON.stringify(heard)), r.transcript_sha256);
    eq(hash(JSON.stringify(before)), previous.recognition.transcript_sha256);
    eq(
      Object.keys(heard).filter((k) => heard[k] !== before[k]),
      r.raw_changes,
    );
    eq(r.raw_marker, heard.U12);
    eq(
      heard.U12,
      source === "gb"
        ? "What would someone see about my running on Route X?"
        : "What would someone see about my running on route X?",
    );
    // Only the script spells out the letter X. Never equate “root” and “route”.
    let count = 0;
    for (const [id, ref] of Object.entries(original)) {
      const reference = words(
        id === "U12" ? ref.replace(/route ex/i, "route X") : ref,
      );
      eq(words(heard[id]), reference, id);
      count += reference.length;
    }
    eq(count, r.reference_words);
    assert(Date.parse(r.start) < Date.parse(r.finish));
  }
  eq(row.prior_failures, []);
  eq(row.recovered, row.prior_failures);
  eq(row.regressions, []);
  eq(row.added_by_live, []);
  for (const run of [row.offline, row.live]) {
    eq([run.passed, run.conversation, run.review], [79, 62, 17]);
    eq(run.changed, []);
    eq(run.changed_dispatch_counts, []);
    eq(run.failures, {});
    eq(run.probe_failures, []);
    assert(Date.parse(run.start) < Date.parse(run.finish));
    if (speech)
      assert(Date.parse(run.start) >= Date.parse(row.recognition.finish));
  }
  eq(row.offline.primary, []);
  eq(row.offline.probes, []);
  eq(row.live.probes_kept_local, 6);
  for (const [key, n] of [
    ["primary", 19],
    ["probes", 7],
  ]) {
    const calls = row.live[key];
    eq(calls.length, n);
    eq(
      calls.map((c) => c.slice(0, 4)),
      previous.live[key].map((c) => c.slice(0, 4)),
    );
    for (const [id, status, wanted, label, ms] of calls) {
      eq(status, "200", id);
      eq(wanted, label, id);
      assert(Number.isInteger(ms) && ms >= 0);
    }
  }
  for (const [id, v] of Object.entries(row.targeted)) {
    eq(v.heard, speech ? table[id] : []);
    eq(v.steps, expected.find((r) => r.id === id).steps);
  }
  for (const id of six) eq(row.targeted[id].heard, speech ? table[id] : []);
  for (const id of ["R07", "R08"])
    eq([row.targeted[id].attempts, row.targeted[id].real], [1, 0]);
  for (const id of ["R09", "G3-09", "D02", "R01"])
    eq([row.targeted[id].attempts, row.targeted[id].real], [1, 1]);
  eq(row.targeted.R11.real, 0);
  eq(row.targeted.R11.attempts, 0);
  eq(row.targeted.R11.steps, ["local unavailable"]);
  eq(row.targeted.R09.steps.at(-1), "stale");
}

const checks = data.checks;
eq(checks.decoder_sha256, data.decoder_sha256);
eq(checks.homophones.length, 16);
const contrasts = JSON.parse(
  read("live/first-pass/duration-guard/contrasts.json"),
);
eq(checks.contrasts, contrasts.rows);
eq(checks.contrasts.length, 12);
for (const row of checks.contrasts)
  eq(row.heard, contrasts.lines[row.case - 1]);
const probeSets = [];
for (const voice of ["Daniel", "Samantha"]) {
  const group = checks.homophones.filter((x) => x.voice === voice);
  eq(
    group.map((x) => x.target),
    ["root", "root", "root", "root", "route", "route", "route", "route"],
  );
  eq(new Set(group.map((x) => x.reference)).size, 8);
  probeSets.push(group.map((x) => x.reference));
  for (const probe of group) {
    eq(probe.matched, true);
    eq(words(probe.heard), words(probe.reference));
    eq(
      words(probe.heard).filter((s) => ["root", "route"].includes(s)),
      [probe.target],
    );
  }
}
eq(probeSets[0], probeSets[1]);
eq(new Set(checks.homophones.map((x) => x.sha256)).size, 16);
const duration = JSON.parse(
  read("live/first-pass/duration-guard/duration.json"),
);
const ordered = (rows) =>
  [...rows].sort((a, b) => (a.voice + a.key).localeCompare(b.voice + b.key));
eq(ordered(checks.duration), ordered(duration.rows));
eq(checks.duration.length, 29);
let commands = 0;
for (const t of checks.duration) {
  eq(t.word_change, false);
  eq(words(t.original), words(t.padded));
  if (!t.key.startsWith("U")) {
    eq(words(t.original), words(t.key));
    commands++;
  } else {
    eq(t.sha256, JSON.parse(audio).clips[t.voice].sha256[t.key]);
    eq(
      t.original,
      data.inputs[t.voice].recognition.raw_differences[t.key] ??
        original[t.key],
    );
  }
}
eq(commands, 8);
console.log(
  "Verified first pass, 79/79 per voice and text offline and live. Zero regressions. Only U12 changed. 0/310 word errors per voice, route X kept private, 57 primary calls and 21 probes.",
);
console.log(
  "16 homophones, 12 contrasts, 21 padded replies, 8 paired commands, 9 boundaries and 6 edit controls passed separately.",
);
