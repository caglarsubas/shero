// Independent Direct Review checks. No changes to the 41 or 21 case suites.
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { digest, read, suite } from "../suite/isolated.mjs";

const here = import.meta.dirname;
const local = (name) => readFileSync(join(here, name), "utf8");

function checkSaved(inputs) {
  const record = JSON.parse(local("review-results.json"));
  const { before, after, comparison, unchanged_conversations: replay } = record;
  assert.equal(record.synthetic, true);
  assert.equal(replay.after_json_sha256, digest(local("after.json")));
  assert.equal(replay.runs.length, 2);
  for (const [index, r] of [before, after].entries()) {
    assert.equal(r.suite_sha256, inputs);
    assert.equal(
      r.editor_sha256,
      r.developer_source_sha256["apps/web/app/review.tsx"],
    );
    assert.equal(r.application_sha256, replay.runs[index].application_sha256);
    assert.equal(replay.runs[index].passed, 62);
    assert.equal(r.total, 17);
    assert.equal(r.passed, r.total - r.failed.length);
  }
  const ids = after.rows.map((r) => r.id);
  assert.equal(ids.length, 17);
  assert.equal(new Set(ids).size, 17);
  const editorRows = after.rows.filter((r) => r.id.startsWith("E"));
  assert.equal(editorRows.length, 9);
  assert.deepEqual(
    before.editor_observations.map((r) => r.id),
    editorRows.map((r) => r.id),
  );
  const fixed = before.editor_observations
    .filter((r, i) => {
      assert.equal(r.service, editorRows[i].service);
      assert.equal(editorRows[i].asks_trip, i < 7);
      return !r.asks_trip && editorRows[i].asks_trip;
    })
    .map((r) => r.id);
  assert.deepEqual(fixed, ["E02", "E03", "E04", "E06", "E07"]);
  assert.deepEqual(fixed, before.failed);
  assert.deepEqual(after.failed, []);
  assert(after.rows.every((r) => r.failures.length === 0));
  assert.deepEqual(comparison, { fixed, remaining: [], regressions: [] });
  const keyboard = record.keyboard_followup;
  assert.equal(keyboard.application_sha256, after.application_sha256);
  assert.equal(
    keyboard.editor_sha256,
    keyboard.developer_source_sha256["apps/web/app/review.tsx"],
  );
  assert.equal(keyboard.conversations_passed, replay.runs[1].passed);
  assert.equal(keyboard.direct_review_passed, after.passed);
  assert(
    keyboard.identical_conversation_results &&
      keyboard.identical_direct_review_rows,
  );
  assert.deepEqual(keyboard.regressions, []);
  console.log(
    "Saved Direct Review checks. 12/17 to 17/17. Five fixed, zero regressions.",
  );
  return 0;
}

function editor() {
  const source = readFileSync(
    join(here, "../../../../apps/web/app/review.tsx"),
    "utf8",
  );
  assert(
    /unnamedDuration\(text, commuteSelected\)/.test(source),
    "Recheck which function handles a selected commute in Review.",
  );
  return digest(source);
}

async function main() {
  const mode = process.argv[2];
  assert(
    process.argv.length <= 3 && [undefined, "--json", "--check"].includes(mode),
    "Use review.mjs [--json | --check]",
  );
  // The original suite does not export its protected setup. Take only that
  // prelude, from one verified version, inside a disposable sibling copy.
  const original = read("evaluate.mjs");
  assert.equal(
    digest(original),
    "c9e5a33e912c482423639ef72bb9ae22a799020b77c94174430d2be18e92715a",
  );
  const end = original.indexOf("async function family(");
  assert(end > 0);
  const body = local("review-checks.mjs");
  const worker = original.slice(0, end) + body;
  const inputs = digest(
    [worker, read("cases.json"), read("rules.mjs"), read("isolated.mjs")]
      .map(digest)
      .join("\n"),
  );
  if (mode === "--check") return checkSaved(inputs);
  const ui = editor();
  const dir = mkdtempSync(join(here, "../.review-"));
  try {
    for (const f of ["isolated.mjs", "rules.mjs", "cases.json"])
      copyFileSync(join(suite, f), join(dir, f));
    writeFileSync(join(dir, "evaluate.mjs"), worker);
    const { replay } = await import(pathToFileURL(join(dir, "isolated.mjs")));
    const start = new Date().toISOString();
    const { node, postgres, source, rows } = replay();
    assert.equal(ui, editor(), "Review changed during the run.");
    assert.equal(rows.length, 17);
    assert.equal(new Set(rows.map((r) => r.id)).size, 17);
    const failed = rows.filter((r) => r.failures.length).map((r) => r.id);
    const result = {
      synthetic: true,
      started_utc: start,
      finished_utc: new Date().toISOString(),
      node,
      postgres,
      suite_sha256: inputs,
      application_sha256: source,
      editor_sha256: ui,
      passed: rows.length - failed.length,
      total: rows.length,
      failed,
      rows,
    };
    if (mode === "--json") console.log(JSON.stringify(result, null, 2));
    else {
      console.log(
        result.passed +
          "/17 Direct Review checks passed. Separate from the 62.",
      );
      for (const r of rows)
        if (r.failures.length) console.log(r.id, r.failures.join(" "));
    }
    return failed.length ? 1 : 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
try {
  process.exitCode = await main();
} catch (e) {
  console.error("Direct Review incomplete. " + e.message.split("\n")[0]);
  process.exitCode = 2;
}
