// A deterministic comparison for prompts without prior physical captures.
// This runs no app endpoint, recorder or model.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join, dirname } from "node:path";
import { createRequire } from "node:module";
import { hash, utterances } from "../inputs.mjs";
const here = import.meta.dirname;
const root = resolve(here, "../../../../..");
const revision = "d7b133a3624c1386034d13bf4ae1d2109eb2ba31";
const manifest = readFileSync(
  join(root, "resources/docs/validation/voice-route/app.sha256"),
);
assert.equal(
  hash(manifest),
  "c19ceba3d254b7c955845f44d645f71dd2598f3fe9604ccd6b12f722347580e1",
);
// The live checkout can change during a device review. Import verified copies
// of the original dependency tree without touching the working tree.
function loadReview(pins, bytes) {
  const dir = mkdtempSync(join(tmpdir(), "shero-mic-review-"));
  try {
    for (const line of pins.toString().trim().split("\n")) {
      const [h, name] = line.split("  ");
      if (
        !/^packages\/(domain|contracts|providers)\//.test(name) &&
        name !== "apps/web/app/ask-voice.tsx"
      )
        continue;
      const source = bytes(name);
      assert.equal(hash(source), h, name);
      const path = join(dir, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, source);
    }
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
    return createRequire(import.meta.url)(
      join(dir, "packages/providers/ask-scope.ts"),
    ).reviewKind;
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}
const reviewKind = loadReview(manifest, (name) =>
  execFileSync("git", ["cat-file", "blob", revision + ":" + name], {
    cwd: root,
  }),
);
const app = process.argv[2];
let candidate;
if (app) {
  const pins = readFileSync(
    join(root, ".local/fold7-mic/esRNCJMICQ4Yncddb7CF_/app.sha256"),
  );
  assert.equal(
    hash(pins),
    "2ae1fe3fc51596c840850551736df5aace321775c147f496ba71062b969e88f0",
  );
  candidate = loadReview(pins, (name) => readFileSync(join(app, name)));
}
const raw = readFileSync(join(here, "../route-marker/results.json"));
assert.equal(
  hash(raw),
  "aed8cc1f6bf4519a9b65987dd7dd4a1e594f4513bd0718944edc166dd4412f27",
);
const source = JSON.parse(raw);
const voiceStates = [];
for (const v of ["gb", "us"]) {
  const rec = source.inputs[v].recognition;
  const heard = {
    ...Object.fromEntries(utterances.map((u) => [u.id, u.text])),
    ...rec.raw_differences,
  };
  assert.equal(hash(JSON.stringify(heard)), rec.transcript_sha256);
  if (candidate) {
    for (const [key, text] of Object.entries(heard))
      assert.equal(candidate(text), reviewKind(text), v + " " + key);
  }
  voiceStates.push(
    Object.fromEntries(
      Object.keys(heard).map((id) => [id, reviewKind(heard[id])]),
    ),
  );
}
assert.deepEqual(voiceStates[0], voiceStates[1]);
const physical = JSON.parse(
  readFileSync(join(here, "synthetic.json")),
).prior_screen_states;
for (const [key, value] of Object.entries(physical))
  assert.equal(voiceStates[0][key], value);
console.log(
  JSON.stringify(
    {
      source: "synthetic_review_function_only",
      build_manifest_sha256: hash(manifest),
      both_voices: voiceStates[0],
    },
    null,
    2,
  ),
);
