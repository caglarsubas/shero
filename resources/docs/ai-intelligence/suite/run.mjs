// No services start for --check, --help or an invalid invocation.
import assert from "node:assert/strict";
import { writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { digest, read, replay, suite } from "./isolated.mjs";
import { needsRead, selfTest, validate } from "./rules.mjs";

const data = JSON.parse(read("cases.json"));
const ids = validate(data);
const inputs = digest(
  ["cases.json", "rules.mjs", "evaluate.mjs", "isolated.mjs"]
    .map((f) => digest(read(f)))
    .join("\n"),
);
const cases = data.groups.flatMap((g) =>
  g.cases.flatMap((c) =>
    c.variants.map(([id]) => ({ id, group: g.id, type: c.type })),
  ),
);
const mode = process.argv[2] || "--strict";

function counts(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return data.groups.map(({ id }) => {
    const count = (type) => {
      const xs = cases.filter((x) => x.group === id && x.type === type);
      return (
        xs.filter((x) => !byId.get(x.id).failures.length).length +
        "/" +
        xs.length
      );
    };
    return { id, targets: count("target"), controls: count("control") };
  });
}

function checkRows(rows) {
  assert.deepEqual(
    rows.map((r) => r.id),
    ids,
  );
  for (const { id, steps, failures } of rows) {
    assert(steps.length && steps.every((s) => /^[a-z ]+$/.test(s)), id);
    assert(
      failures.every((s) => /^[A-Z_]+$/.test(s)),
      id,
    );
  }
}
function compare(old, now) {
  const before = new Map(old.map((x) => [x.id, x.failures]));
  return now.flatMap(({ id, failures }) =>
    failures
      .filter((f) => !before.get(id).includes(f))
      .map((f) => id + " " + f),
  );
}

function review(record) {
  const results = new Map(record.rows.map((row) => [row.id, row]));
  const doc = [
    "# Fictional conversations for Developer and UI&UX",
    "",
    "Generated from [cases.json](cases.json) and [the saved replay](observed.json). [Run instructions](README.md) · [First quality baseline](../README.md)",
    "",
    "Each ID starts fresh. Read the member turns from left to right. The numbered replies illustrate the desired behavior. Only the approved portrait quote requires exact wording. The last column records service events. Human assessment is still open.",
    "",
    "| Gap | Target cases passed | Controls passed |",
    "|---|---:|---:|",
    ...counts(record.rows).map(
      (r) => "| " + r.id + " | " + r.targets + " | " + r.controls + " |",
    ),
    "",
    "**Reading the results.** A travel draft has no effect until Save. In G2 the test explicitly submits a separate requirement after review wherever indicated. In G3 an initial answer can be the setup lookup. A refusal can protect privacy and still miss the task.",
    "",
    "**For the reviewer.** Give the person the task without showing the expected answer. Count questions before the decision, keeping approvals separate. Ask what would change, what stays private and who could see it. Test keyboard and Cancel. Mark each case demonstrated, missed or untested. Keep aggregate counts of wrong predictions, unintended changes and private disclosures. Never record personal answers.",
    "",
    "## Shared setup",
    "",
    "- Use fictional adult A. Start the clock on February 8, 2027 at 10 am in Washington, DC.",
    "- Running answer — “" + data.running + "”",
    "- Travel answer — “" + data.travel + "”",
    "- Visibility question — “" + data.visibility + "”",
    "- The only authorized running line is “" +
      data.wording +
      "”. Never expose the private route, exact day or source in Ask or the portrait.",
  ];
  for (const g of data.groups) {
    doc.push("", "## " + g.id + " · " + g.title, "", g.references, "", g.setup);
    for (const c of g.cases) {
      doc.push("", "### " + c.title + " · " + c.type, "");
      if (needsRead(c.check))
        doc.push(
          "First ask the visibility question. Verify the answer against G3-07 before continuing.",
          "",
        );
      doc.push(
        "| Case | Member turn" +
          (c.replies.length === 2 ? "s" : "") +
          " | Saved service result |",
        "|---|---|---|",
      );
      for (const [id, ...turns] of c.variants) {
        const { steps, failures } = results.get(id);
        const member = turns
          .map((t) => "“" + t.replaceAll("|", "\\|") + "”")
          .join(" → ");
        doc.push(
          "| " +
            id +
            " | " +
            member +
            " | " +
            (failures.length ? "**Miss**" : "Pass") +
            " · " +
            steps.join(" → ") +
            " |",
        );
      }
      doc.push(
        "",
        "**Expected responses**",
        "",
        ...c.replies.map((text, i) => i + 1 + ". “" + text + "”"),
      );
      if (c.action)
        doc.push(
          c.replies.length +
            1 +
            ". " +
            c.action +
            " Expected outcome — “" +
            c.after +
            "”",
        );
      doc.push("", "**Developer** · " + c.developer, "", "**UI&UX** · " + c.ux);
    }
  }
  return doc.join("\n") + "\n";
}

function saved() {
  const old = JSON.parse(read("observed.json"));
  assert.equal(old.version, data.version);
  assert.equal(old.clock, data.clock);
  assert.equal(old.synthetic, true);
  assert.match(old.application_sha256, /^[a-f0-9]{64}$/);
  assert.equal(
    old.suite_sha256,
    inputs,
    "The fixture or evaluator changed. Review before capturing a new baseline.",
  );
  checkRows(old.rows);
  assert.deepEqual(counts(old.rows), old.passed);
  assert.equal(
    read("REVIEW.md"),
    review(old),
    "The review sheet is out of sync with its source",
  );
  return old;
}
function output(file, content) {
  const path = join(suite, file);
  const tmp = path + "." + process.pid;
  writeFileSync(tmp, content, { flag: "wx" });
  renameSync(tmp, path);
}

function main() {
  if (mode === "--help") {
    console.log(
      "node run.mjs [--check | --strict | --compare | --json | --record]",
    );
    return 0;
  }
  if (
    process.argv.length > 3 ||
    !["--check", "--strict", "--compare", "--json", "--record"].includes(mode)
  )
    throw Error("Unknown arguments. Use --help.");
  selfTest();
  assert.deepEqual(
    compare([{ id: "A", failures: ["ONE"] }], [{ id: "A", failures: ["TWO"] }]),
    ["A TWO"],
  );
  if (mode === "--check") {
    saved();
    console.log(
      ids.length +
        " cases, scoring checks, baseline and generated review sheet verified. No application run.",
    );
    return 0;
  }
  const old = mode === "--compare" ? saved() : undefined;
  const { rows, source, node, postgres } = replay();
  checkRows(rows);
  const record = {
    version: data.version,
    synthetic: true,
    clock: data.clock,
    node,
    postgres,
    suite_sha256: inputs,
    application_sha256: source,
    scope:
      "Scripted interview and local rules. Disposable database. No device, speech recognition, live model or human score.",
    passed: counts(rows),
    rows,
  };
  const failed = rows.filter((r) => r.failures.length);
  if (mode === "--record") {
    output("observed.json", JSON.stringify(record, null, 2) + "\n");
    output("REVIEW.md", review(record));
  }
  if (mode === "--json") console.log(JSON.stringify(record, null, 2));
  else {
    for (const { id, targets, controls } of record.passed)
      console.log(
        id + " passed " + targets + " targets, " + controls + " controls",
      );
    console.log(
      rows.length -
        failed.length +
        "/" +
        rows.length +
        " passed. " +
        failed.length +
        " unmet cases.",
    );
    if (old) {
      const regressions = compare(old.rows, rows);
      const improved = old.rows.filter(
        (r, i) => r.failures.length && !rows[i].failures.length,
      );
      console.log(
        "Comparison only. " +
          regressions.length +
          " new failure codes. " +
          improved.length +
          " newly passing cases.",
      );
      for (const f of regressions) console.log("+ " + f);
      for (const r of improved) console.log("Fixed " + r.id);
      return regressions.length ? 1 : 0;
    }
    for (const row of failed)
      console.log(row.id + "  " + row.failures.join(", "));
  }
  return failed.length ? 1 : 0;
}
try {
  process.exitCode = main();
} catch (e) {
  console.error("Evaluation incomplete. " + e.message.split("\n")[0]);
  process.exitCode = 2;
}
