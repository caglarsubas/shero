// Reuse the frozen launcher and scoring helpers byte for byte in a disposable
// sibling directory. Its child always runs under ai-intelligence/.local.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { digest, read, suite } from "../suite/isolated.mjs";

const here = import.meta.dirname;
const root = resolve(suite, "../../../..");
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
function stamp() {
  const head = git("rev-parse", "HEAD");
  const dirty = git(
    "status",
    "--porcelain",
    "--untracked-files=all",
    "--",
    "packages/contracts",
    "packages/db",
    "packages/domain",
    "packages/providers",
    "tests/helpers.ts",
    "apps/web/app/ask.tsx",
    "apps/web/app/use-ask.ts",
  );
  return { head, clean: !dirty };
}
async function main() {
  const json = process.argv[2] === "--json";
  assert(process.argv.length === (json ? 3 : 2), "Use run.mjs [--json]");
  const local = (f) => readFileSync(join(here, f), "utf8");
  const cases = JSON.parse(local("cases.json"));
  assert.equal(cases.length, 21);
  assert.equal(new Set(cases.map(([id]) => id)).size, cases.length);
  for (const [id, kind, mode, question, purpose] of cases) {
    const family = {
      commute: "C",
      date: "D",
      running: "R",
      private: "R",
      withdraw: "R",
      unavailable: "R",
    };
    assert(
      Object.hasOwn(family, kind) &&
        id[0] === family[kind] &&
        /^[CDR]\d\d$/.test(id),
    );
    assert(
      ["off", "label", "offline", "timeout", "cancel", "wrong"].includes(mode),
    );
    assert(question.trim());
    if (kind === "withdraw" || (kind === "running" && mode !== "cancel"))
      assert(["sharing", "matching"].includes(purpose));
    else assert.equal(purpose, undefined);
  }
  const fixtures = JSON.parse(read("cases.json"));
  const suiteHash = digest(
    [
      local("cases.json"),
      local("run.mjs"),
      local("evaluate.mjs"),
      read("cases.json"),
      read("rules.mjs"),
      read("isolated.mjs"),
    ]
      .map(digest)
      .join("\n"),
  );
  const before = stamp();
  const dir = mkdtempSync(join(here, "../.routing-"));
  try {
    for (const f of ["isolated.mjs", "rules.mjs"])
      copyFileSync(join(suite, f), join(dir, f));
    copyFileSync(join(here, "evaluate.mjs"), join(dir, "evaluate.mjs"));
    writeFileSync(join(dir, "cases.json"), JSON.stringify({ cases, fixtures }));
    const { replay } = await import(pathToFileURL(join(dir, "isolated.mjs")));
    const { rows, source, node, postgres } = replay();
    const after = stamp();
    assert.deepEqual(
      rows.map((x) => x.id),
      cases.map((x) => x[0]),
    );
    for (const { steps, failures, calls } of rows) {
      assert(
        steps.length &&
          steps.every((s) =>
            /^(stale|(local|engine|fallback) (answer|clarify|unavailable|draft|decision))$/.test(
              s,
            ),
          ),
      );
      assert(failures.every((code) => /^[A-Z_]+$/.test(code)));
      assert(Number.isInteger(calls) && calls >= 0);
    }
    const missing = rows.filter((x) => x.failures.length);
    const record = {
      synthetic: true,
      tested_revision:
        before.clean && after.clean && before.head === after.head
          ? before.head
          : null,
      suite_sha256: suiteHash,
      application_sha256: source,
      node,
      postgres,
      scope:
        "Fictional text and in-process classifier doubles. No live provider or device.",
      passed: rows.length - missing.length,
      total: rows.length,
      rows,
    };
    if (json) console.log(JSON.stringify(record, null, 2));
    else {
      console.log(
        record.passed + "/" + record.total + " routing checks passed.",
      );
      for (const row of missing)
        console.log(row.id + " " + row.failures.join(", "));
      if (!record.tested_revision)
        console.log(
          "Working copy only. Use a clean revision for final evidence.",
        );
    }
    return missing.length ? 1 : 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
try {
  process.exitCode = await main();
} catch (e) {
  console.error("Routing checks incomplete. " + e.message.split("\n")[0]);
  process.exitCode = 2;
}
