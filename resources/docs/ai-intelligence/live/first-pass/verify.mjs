// Check saved measurements, raw fictional transcripts, and actual dispatches.
// Uses no inference, device, database, personal data or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expected, utterances, hash, read, table } from "../inputs.mjs";
import { fixedService, scratch, misses } from "../recovery/fixed.mjs";
const get = (name) => readFileSync(join(import.meta.dirname, name));
const earlier = process.argv.includes("--whole-clip");
const fresh = process.argv.includes("--scratch");
assert(
  process.argv.slice(2).every((x) => ["--scratch", "--whole-clip"].includes(x)),
);
const current = (name) => get((earlier ? "" : "duration-guard/") + name);
const data = JSON.parse(
  fresh
    ? readFileSync(join(scratch, "first-pass.json"))
    : current("results.json"),
);
const old = JSON.parse(read("live/recovery/after.json"));
const reference = JSON.parse(read("live/results.json"));
const audio = JSON.parse(get("audio.json"));
const eq = (a, b, why) => assert.deepEqual(a, b, why);
const passed = expected.map((r) => r.id);
eq(passed.length, 79);
eq(new Set(passed).size, 79);
eq(data.case_ids, passed);
eq(data.decoder_sha256, hash(current("decoder.py")));
eq(
  data.decoder_sha256,
  earlier
    ? "fa567f3c12996f30f7049d3827a9b05da58117d952558b2781aab3ee63012a0e"
    : "140eb5d699fb3af241bb834589aaa642c5bcd7b18630b60213b6eb8903fa0a09",
);
eq(data.audio_manifest_sha256, hash(get("audio.json")));
eq(data.baseline_sha256, hash(read("verification/77169ac.json")));
eq(data.prior_sha256, hash(read("live/recovery/after.json")));
eq(data.service_sha256, fixedService);
eq(data.model, "ministral-3:8b");
for (const script of [
  "profile_config.py",
  "measure.py",
  "contrasts.py",
  "duration.py",
  "score.mjs",
])
  eq(data.replay_scripts[script], hash(get(script)));
eq(data.boundaries_unchanged, 9);
eq(data.edits_unchanged, 6);
eq(Object.keys(data.inputs), ["gb", "us", "text"]);
const six = misses.map((m) => m.id);
for (const [source, row] of Object.entries(data.inputs)) {
  const speech = source !== "text";
  if (speech) {
    const recog = row.recognition;
    eq(recog.pcm_sha256, reference.cohorts[source].recognition.stimulus_sha256);
    eq(recog.pcm_sha256, audio.clips[source].stimulus_sha256);
    eq(
      Object.keys(audio.clips[source].sha256),
      utterances.map((u) => u.id),
    );
    eq([recog.clips, recog.turns, recog.reference_words], [65, 140, 310]);
    const transcripts = Object.fromEntries(
      utterances.map((u) => [u.id, u.text]),
    );
    for (const [key, value] of Object.entries(recog.raw_differences)) {
      assert(Object.hasOwn(transcripts, key) && value !== transcripts[key]);
      transcripts[key] = value;
    }
    eq(hash(JSON.stringify(transcripts)), recog.transcript_sha256);
    for (const u of utterances) {
      if (u.id === "U12") continue;
      const norm = (x) =>
        x
          .toLowerCase()
          .replace(/[^a-z0-9 ']/g, "")
          .trim();
      eq(norm(transcripts[u.id]), norm(u.text), u.id);
    }
    eq(recog.word_edits, source === "gb" ? 1 : 0);
    eq(recog.word_errors, source === "gb" ? { U12: 1 } : {});
    eq(
      transcripts.U12,
      source === "gb"
        ? "What would someone see about my running on root X?"
        : "What would someone see about my running on Route X?",
    );
  }
  eq(row.prior_failures, source === "gb" ? six : []);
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
    const prior = old.cohorts.text.live[key].calls_by_case;
    const expectedCalls = Object.entries(prior)
      .flatMap(([id, cs]) => cs.map((c) => id + " " + c[2]))
      .sort();
    eq(calls.map(([id, , intent]) => id + " " + intent).sort(), expectedCalls);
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
eq(data.contrasts.decoder_sha256, data.decoder_sha256);
eq(data.contrasts.lines.length, 6);
eq(data.contrasts.rows.length, 12);
for (const voice of ["Daniel", "Samantha"]) {
  const rows = data.contrasts.rows.filter((x) => x.voice === voice);
  eq(
    rows.map((r) => r.case),
    [1, 2, 3, 4, 5, 6],
  );
  eq(
    rows.map((r) => r.heard),
    data.contrasts.lines,
  );
}
const selection = JSON.parse(get("selection.json"));
eq(selection.revision, data.revision);
eq(selection.stages.length, 3);
for (const [index, stage] of selection.stages.entries()) {
  for (const name of ["gb", "us"]) {
    const failures =
      name === "gb"
        ? [["G1-04", "G3-03", "R02", "S02"], ["G3-03"], []]
        : [["R02"], [], []];
    const result = stage[name];
    eq(result.failures, failures[index]);
    eq(result.passed, 79 - result.failures.length);
    eq(
      result.details.map((r) => r.id),
      result.failures,
    );
    eq(result.recovered, name === "gb" ? six : []);
    if (index === 2 && earlier) {
      eq(stage.decoder_sha256, data.decoder_sha256);
      eq(result.input_sha256, data.inputs[name].recognition.transcript_sha256);
    }
  }
}
const duration = JSON.parse(
  fresh
    ? readFileSync(
        join(scratch, "..", "first-pass", data.decoder_sha256, "duration.json"),
      )
    : current("duration.json"),
);
eq(duration.decoder_sha256, data.decoder_sha256);
eq(duration.padded_samples, 16000);
const normWords = (t) => t.toLowerCase().match(/[a-z']+/g);
const short = duration.rows.filter((r) => r.key.startsWith("U"));
eq(short.length, 21);
eq(new Set(short.map((r) => r.voice + r.key)).size, 21);
for (const r of short) {
  eq(r.sha256, audio.clips[r.voice].sha256[r.key]);
  assert(r.original_samples < 16000);
  eq(
    r.original,
    data.inputs[r.voice].recognition.raw_differences[r.key] ??
      utterances.find((u) => u.id === r.key).text,
  );
}
for (const r of duration.rows)
  eq(
    r.word_change,
    JSON.stringify(normWords(r.original)) !==
      JSON.stringify(normWords(r.padded)),
  );
eq(
  short
    .filter((r) => r.word_change)
    .map((r) => [r.voice, r.key, r.original, r.padded]),
  earlier ? [["gb", "U42", "for matching.", "Full matching."]] : [],
);
const commands = duration.rows.filter((r) => !r.key.startsWith("U"));
eq(commands.length, 8);
for (const column of ["original", "padded"])
  eq(
    commands
      .filter(
        (r) =>
          JSON.stringify(normWords(r[column])) !==
          JSON.stringify(normWords(r.key)),
      )
      .map((r) => [r.voice, r.key, r[column]]),
    earlier ? [["gb", "Stop.", "stock."]] : [],
  );
if (!earlier) {
  const bridge = JSON.parse(current("bridge.json"));
  const browser = JSON.parse(current("browser.json"));
  eq(browser.build, bridge.build);
  eq(Object.keys(browser.records), [
    "chromium-411",
    "chromium-749",
    "webkit-411",
    "webkit-749",
  ]);
  for (const r of Object.values(browser.records)) {
    eq(
      [
        r.matched,
        r.edits,
        r.pre_submit_lookups,
        r.lookups,
        r.other_writes,
        r.unchanged,
      ],
      [6, 0, 0, 6, 0, true],
    );
  }
  const repeat = JSON.parse(current("repeat.json"));
  eq(repeat.decoder_sha256, data.decoder_sha256);
  for (const [name, rows] of [
    ["duration", duration.rows],
    ["contrasts", data.contrasts.rows],
  ]) {
    eq(repeat.repeat[name], {
      count: rows.length,
      differences: 0,
      sha256: hash(JSON.stringify(rows)),
    });
  }
  eq(bridge.build, "1krK4DRM2kcAgv3hlELvu");
  eq(bridge.sources_checked, 224);
  eq(
    bridge.sources_sha256,
    "781497d06a5cb9b791c1c8c7ad2801d70bb3102d3ef3b526ab3d8ce7b39a1bc4",
  );
  eq(
    bridge.key_sources[
      "resources/docs/ai-intelligence/live/first-pass/duration-guard/decoder.py"
    ],
    data.decoder_sha256,
  );
  eq(
    bridge.key_sources[
      "resources/docs/ai-intelligence/live/first-pass/audio.json"
    ],
    data.audio_manifest_sha256,
  );
  for (const name of ["gb", "us"]) {
    const clip = bridge.matched[name],
      scored = data.inputs[name].recognition;
    eq(clip.matched, 65);
    eq(clip.differences, []);
    eq(clip.audio_sha256, scored.pcm_sha256);
    eq(clip.decoder_sha256, data.decoder_sha256);
    eq(clip.transcripts_sha256, scored.transcript_sha256);
    eq(repeat.repeat[name].sha256, scored.transcript_sha256);
    eq(repeat.repeat[name].differences, 0);
    eq(repeat.repeat[name].count, 65);
  }
  const first = JSON.parse(get("duration.json"));
  eq(data.contrasts, JSON.parse(current("contrasts.json")));
  eq(
    duration.rows.map((x) => [x.voice, x.key, x.sha256]),
    first.rows.map((x) => [x.voice, x.key, x.sha256]),
  );
  const initial = JSON.parse(get("results.json"));
  for (const key of ["gb", "us", "text"]) {
    const a = data.inputs[key],
      b = initial.inputs[key];
    eq(a.targeted, b.targeted);
    for (const kind of ["primary", "probes"])
      eq(
        a.live[kind].map((c) => c.slice(0, 4)),
        b.live[kind].map((c) => c.slice(0, 4)),
      );
  }
}
console.log(
  earlier
    ? "Earlier whole-clip controls include one changed short reply and a Daniel Stop error at both lengths."
    : "Audible duration verified. 21/21 stable with extra silence, 8/8 commands correct at both lengths.",
);
console.log(
  "Verified 79/79 each, unedited Daniel, Samantha and text. All six recovered on first pass. No case regressions. 12/12 independent contrasts. 57 actual calls and 21 extra probes.",
);
