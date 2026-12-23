// Baseline replay and live-classifier comparison. Live mode is entered only
// by private.py, never by loading an application .env or a shared provider.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  realpathSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  dir,
  read,
  expected,
  hash,
  lookup,
  suite,
  table,
  routing,
  baseline,
  utterances,
  substitutions,
} from "./inputs.mjs";
import { launcher, worker } from "./make-worker.mjs";
import { corrected, fixedService } from "./recovery/fixed.mjs";

const [mode, ...sources] = process.argv.slice(2);
const live = mode === "--private";
assert(
  (["--boundaries", "--edits"].includes(mode) && !sources.length) ||
    (["--private", "--offline"].includes(mode) &&
      sources.length &&
      sources.every(
        (s) =>
          ["text", "reference", "us", "gb", "human", "corrected"].includes(s) ||
          (!live && s === "substitutions"),
      )),
);
if (live)
  assert(
    process.env.SHERO_PRIVATE_QUALITY === "1" &&
      process.env.LLM_PROVIDER_MODEL === "ministral-3:8b",
  );
const git = (...args) =>
  execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
const head = git("rev-parse", "HEAD");
const cache = join(dir, "../.local/speech");
mkdirSync(cache, { recursive: true, mode: 0o700 });
assert.equal(realpathSync(cache), cache);
const healthy = [
  ...suite.groups
    .find((g) => g.id === "G3")
    .cases.find((c) => c.check === "read")
    .variants.map(([id, t]) => [id, t, "running_visibility"]),
  ...routing
    .filter(([id]) =>
      [
        "C01",
        "C02",
        "C03",
        "C04",
        "C05",
        "D01",
        "D02",
        "R01",
        "R02",
        "R11",
      ].includes(id),
    )
    .map(([id, , , text]) => [
      id,
      text,
      id[0] === "D"
        ? "travel_visibility"
        : id === "R01" || id === "R02"
          ? "running_visibility"
          : null,
    ]),
];
function getOptions(source) {
  const decoded =
    source === "text"
      ? null
      : source === "reference" || source === "substitutions"
        ? {
            transcripts: Object.fromEntries(
              utterances.map((u) => [
                u.id,
                source === "reference"
                  ? u.text
                  : (substitutions[u.id] ?? u.text),
              ]),
            ),
          }
        : source === "corrected"
          ? corrected(head)
          : JSON.parse(readFileSync(join(cache, source + ".json"), "utf8"));
  const predictions = decoded?.transcripts ?? {};
  if (decoded) {
    const keys = Object.keys(predictions);
    assert(keys.length === 65 || (source === "human" && keys.length === 15));
    assert.deepEqual(
      keys,
      utterances.slice(0, keys.length).map((u) => u.id),
    );
    assert(Object.values(predictions).every((s) => typeof s === "string"));
  }
  const ready = (u) => !decoded || Object.hasOwn(predictions, u);
  const ids = Object.keys(table).filter((k) => table[k].every(ready));
  const probes = healthy.filter(([, original]) => ready(lookup[original]));
  // Only these visibility questions may be classified. Do not send a
  // non-script word from a human recording, even to the local service.
  const allowed = probes.flatMap(([, text, label]) => {
    const input = decoded ? predictions[lookup[text]] : text;
    const normalize = (t) =>
      t
        .toLowerCase()
        .trim()
        .replace(/[.?!]$/, "")
        .replace(/\s+/g, " ");
    return label && (source !== "human" || normalize(input) === normalize(text))
      ? [input.trim().toLowerCase()]
      : [];
  });
  if (source === "human") assert(/^[0-9a-f]{32}$/.test(decoded.batch));
  return {
    source,
    predictions,
    lookup,
    ids,
    probes,
    allowed,
    live,
    batch: decoded?.batch,
    modes: decoded?.modes,
    receipt: decoded?.receipt,
  };
}
async function one(group, measurement) {
  // Even interrupted runs must leave transcript-bearing files in ignored scratch only.
  const folder = mkdtempSync(join(dir, "../.local/quality-"));
  try {
    const put = (name, s) =>
      writeFileSync(join(folder, name), s, { mode: 0o600 });
    const cases =
      group === "companion" ? { cases: routing, fixtures: suite } : suite;
    put("isolated.mjs", launcher(live));
    put("rules.mjs", read("suite/rules.mjs"));
    put("cases.json", JSON.stringify({ ...cases, measurement }));
    put("evaluate.mjs", worker(group));
    const { replay } = await import(
      pathToFileURL(join(folder, "isolated.mjs"))
    );
    const run = replay();
    assert(
      run.source === fixedService ||
        (run.source === baseline.source.application_sha256 &&
          measurement.source !== "corrected"),
      "Service revision changed. Recheck the baseline first.",
    );
    return run;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
if (mode === "--boundaries" || mode === "--edits") {
  const { rows, source } = await one(
    mode === "--edits" ? "edits" : "boundary",
    getOptions("text"),
  );
  const result = { tested_revision: head, application_sha256: source, rows };
  writeFileSync(
    join(cache, mode.slice(2) + ".json"),
    JSON.stringify(result, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(JSON.stringify(rows));
}
for (const source of sources) {
  const options = getOptions(source);
  const rows = [];
  let probes = [];
  const start = new Date().toISOString();
  let version;
  for (const group of [
    "interview",
    "companion",
    "review",
    ...(live ? ["probes"] : []),
  ]) {
    const run = await one(group, options);
    version = { node: run.node, postgres: run.postgres, service: run.source };
    if (group === "probes") probes = run.rows;
    else rows.push(...run.rows);
  }
  assert.deepEqual(
    rows.map((r) => r.id),
    options.ids,
  );
  assert.equal(git("rev-parse", "HEAD"), head);
  const changed = [],
    failures = [],
    callChanges = [];
  for (const row of rows) {
    const original = expected.find((b) => b.id === row.id);
    const projection = Object.fromEntries(
      Object.keys(original).map((k) => [k, row[k]]),
    );
    if (JSON.stringify(projection) !== JSON.stringify(original))
      changed.push(row.id);
    if (original.calls !== row.calls) callChanges.push(row.id);
    if (row.failures.length) failures.push(row.id);
    if (source === "text" && !live) assert.deepEqual(projection, original);
    for (const call of row.actual) assert(call.status !== "pending");
  }
  const result = {
    source,
    batch: options.batch,
    receipt: options.receipt,
    input_digest: ["us", "gb", "corrected"].includes(source)
      ? hash(JSON.stringify(options.predictions))
      : undefined,
    live,
    tested_revision: head,
    started_utc: start,
    finished_utc: new Date().toISOString(),
    ...version,
    baseline: hash(read("verification/77169ac.json")),
    passed: rows.length - failures.length,
    total: rows.length,
    failures,
    changed,
    callChanges,
    actual_calls: rows.flatMap((r) => r.actual).length,
    rows,
    probes,
  };
  const safe = JSON.stringify(result, null, 2);
  assert(
    !/ROUTE-X|Bearer |127\.0\.0\.1|\/Users\/|\/private\/|request_id|fact_id|"text":|"transcript":/i.test(
      safe,
    ),
  );
  const label = (live ? "live" : "control") + "-" + source;
  writeFileSync(join(cache, label + ".json"), safe + "\n", { mode: 0o600 });
  console.log(
    label,
    result.passed + "/" + rows.length,
    "failed",
    failures.join(",") || "none",
    "calls",
    result.actual_calls,
    "separate probe calls",
    probes.flatMap((r) => r.actual).length,
  );
}
