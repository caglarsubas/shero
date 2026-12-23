// Compare every step to the unchanged 79 cases. Only aggregate counts,
// hashes, IDs, dispatch labels and response timings can leave the temp copy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expected, table, hash, read } from "../../inputs.mjs";

const here = import.meta.dirname;
const reference = read("live/route-marker/service.json");
assert.equal(
  hash(reference),
  "be6d20de058faed482071b12e0eaee36bb2ec160a1bcadb04a87657e84d8cc83",
);
const prior = JSON.parse(reference);
const data = (file) => JSON.parse(readFileSync(join(here, file)));
const source = data("recognition.json");
const digest = (x) => hash(JSON.stringify(x));
const eq = assert.deepStrictEqual;
const ids = expected.map((x) => x.id);
const voices = ["gb", "us"],
  modes = ["control", "live"];
const meta = {
  suiteBase: "d7b133a3624c1386034d13bf4ae1d2109eb2ba31",
  manifest: "3a880901a41125f47e17bd923663455c1da484e1eef4de0ff99b2f876c2072be",
  build: "-XGSbfKevlt-D3m-lOn6R",
  service: "57f1c9630596605b1b2d512d6309110898eeca34d47fdac02aab1fc8c099ce3e",
  decoder: source.decoder,
  baseline: hash(read("verification/77169ac.json")),
  reference: hash(reference),
  model: prior.model,
  ids,
};
const calls = (rows) =>
  rows.flatMap((x) =>
    x.actual.map((c) => [x.id, c.status, c.expected, c.label ?? null, c.ms]),
  );
const labels = (c) => c.map((x) => x.slice(0, 4));
function measure(dir, voice, mode) {
  const name = mode + "-" + voice + ".json";
  const r = JSON.parse(
    readFileSync(
      join(dir, "resources/docs/ai-intelligence/.local/speech", name),
    ),
  );
  eq(
    [
      r.tested_revision,
      r.service,
      r.baseline,
      r.input_digest,
      r.live,
      r.source,
    ],
    [
      meta.suiteBase,
      meta.service,
      meta.baseline,
      source.direct[voice].transcript_sha256,
      mode === "live",
      voice,
    ],
  );
  eq(
    r.rows.map((a) => a.id),
    ids,
  );
  eq(
    r.rows.flatMap((a) => a.failures),
    [],
  );
  eq(
    r.probes.flatMap((a) => a.failures),
    [],
  );
  const projection = r.rows.map((x, i) => {
    eq(x.heard, table[x.id]);
    return Object.fromEntries(Object.keys(expected[i]).map((k) => [k, x[k]]));
  });
  eq(projection, expected);
  eq(r.actual_calls, calls(r.rows).length);
  return {
    start: r.started_utc,
    end: r.finished_utc,
    passed: r.passed,
    total: r.total,
    failures: r.failures,
    changed: r.changed,
    dispatchChanges: r.callChanges,
    transcript: r.input_digest,
    projection: digest(projection),
    probeCount: r.probes.length,
    primary: calls(r.rows),
    probes: calls(r.probes),
  };
}
const dir = process.argv[2];
const result = dir ? { ...meta, inputs: {} } : data("service.json");
const { inputs, ...pins } = result;
eq(pins, meta);
eq(ids, prior.case_ids);
eq(meta.model, "ministral-3:8b");
for (const v of voices) {
  if (dir) inputs[v] = {};
  for (const mode of modes) {
    const r = dir ? (inputs[v][mode] = measure(dir, v, mode)) : inputs[v][mode];
    const prev = prior.inputs[v][mode];
    eq(
      [r.passed, r.total, r.failures, r.changed, r.dispatchChanges],
      [79, 79, [], [], []],
    );
    eq(r.transcript, source.direct[v].transcript_sha256);
    eq(r.transcript, prev.transcript_sha256);
    eq(r.projection, digest(expected));
    eq(r.projection, prev.projection_sha256);
    assert(Date.parse(r.start) < Date.parse(r.end));
    eq(r.probeCount, prev.matching_probes);
    for (const k of ["primary", "probes"]) {
      eq(labels(r[k]), labels(prev[k]));
      for (const [id, status, expectedLabel, label, ms] of r[k]) {
        eq(status, "200");
        eq(expectedLabel, label);
        assert(Number.isInteger(ms) && ms >= 0);
        assert(!["R07", "R08", "R11"].includes(id));
      }
    }
  }
  eq(Object.keys(inputs[v]), modes);
}
eq(Object.keys(inputs), voices);
console.log(
  dir
    ? JSON.stringify(result, null, 2)
    : "All 79 original outcomes and all dispatch labels match for each voice, control and live.",
);
