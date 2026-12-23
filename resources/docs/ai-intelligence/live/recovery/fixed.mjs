// Frozen outputs of the earlier synthetic-audio decode, including punctuation.
// Keep the application inputs identical across recognition and recovery runs.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import {
  dir,
  hash,
  read,
  table,
  utterances,
  substitutions,
} from "../inputs.mjs";

export const scratch = join(dir, "../.local/speech");
export const fixedService =
  "6d79c3cf9b22cbd541b84d3cea7fe61cecc634e8b1086e9b60f24f153b15a3c6";
export function prepareScratch() {
  mkdirSync(scratch, { recursive: true, mode: 0o700 });
  assert.equal(realpathSync(scratch), scratch);
}
export const get = (name) =>
  JSON.parse(readFileSync(join(scratch, name + ".json"), "utf8"));
const frozen = read("live/recovery/synthetic.json");
assert.equal(
  hash(frozen),
  "0eff6a9553661be25c6a75b81217071ab07873b0839b5b85f3942ac63d4416c2",
);
assert.equal(
  hash(read("live/results.json")),
  "c9f141c831ba9c87dbfafb85b8b6a5c3a2a17ed21e38098c9ceb334d407be436",
);
export const inputs = JSON.parse(frozen);
export const prompts = Object.fromEntries(
  utterances.map((u) => [u.id, u.text]),
);
export const misses = Object.entries(table).flatMap(([id, lines]) =>
  lines.filter((u) => Object.hasOwn(substitutions, u)).map((u) => ({ id, u })),
);
assert.deepEqual(
  misses.map((m) => m.id),
  ["G3-09", "D02", "R01", "R07", "R08", "R09"],
);
export function recognized(name) {
  const transcripts = { ...prompts, ...inputs[name].changes };
  assert.equal(hash(JSON.stringify(transcripts)), inputs[name].sha256);
  return transcripts;
}

// Only a measured request emitted by the rendered Ask component can replace a
// turn. Reject a missing case, duplicate dispatch, stale capture or changed text.
export function corrected(head) {
  const capture = get("capture");
  assert.equal(capture.tested_revision, head);
  assert.equal(capture.input_sha256, inputs.gb.sha256);
  assert.deepEqual(
    capture.edits.map(({ id, u }) => ({ id, u })),
    misses,
  );
  const raw = recognized("gb"),
    transcripts = { ...raw },
    modes = {};
  for (const e of capture.edits) {
    assert(e.before === 0 && e.after === 1 && e.reviewed === true);
    assert(e.mode === "text" || e.mode === "voice");
    assert.equal(e.submitted, prompts[e.u]);
    assert.equal(e.heard, substitutions[e.u]);
    assert(!modes[e.u] || modes[e.u] === e.mode);
    modes[e.u] = e.mode;
    transcripts[e.u] = e.submitted;
  }
  assert.deepEqual(
    Object.keys(transcripts).filter((u) => transcripts[u] !== raw[u]),
    ["U07", "U08", "U48"],
  );
  return { transcripts, modes, receipt: hash(JSON.stringify(capture)) };
}
