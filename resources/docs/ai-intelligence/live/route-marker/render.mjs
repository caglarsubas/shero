// Run with tsx against two clean source copies. Compare initial markup with no user input.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { hash, utterances } from "../inputs.mjs";
const equal = assert.deepStrictEqual;
const data = JSON.parse(
  readFileSync(join(import.meta.dirname, "results.json")),
);
const sources = process.argv.slice(2).map((s) => resolve(s));
equal(sources.length, 2);
const before =
  "Type this request instead. Voice only checks visibility. Nothing has been sent.";
const after =
  "I can’t check this by voice. Type your question instead. Nothing has been sent.";
const pins = [
  "81ca8c823ab40aa1179149e21c7b059d86bc21e5b1f905be1c398082070f5f76",
  "c19ceba3d254b7c955845f44d645f71dd2598f3fe9604ccd6b12f722347580e1",
];
const component = "apps/web/app/ask-voice.tsx";
const manifests = sources.map((root, i) => {
  const raw = readFileSync(join(root, ".local/route-marker/sources.sha256"));
  equal(hash(raw), pins[i]);
  const files = Object.fromEntries(
    raw
      .toString()
      .trim()
      .split("\n")
      .map((line) => line.split("  ").reverse()),
  );
  equal(Object.keys(files).length, 225);
  for (const name of [
    component,
    "packages/providers/ask-scope.ts",
    "packages/providers/ask.ts",
  ])
    equal(hash(readFileSync(join(root, name))), files[name]);
  return files;
});
equal(
  Object.keys(manifests[0]).filter((k) => manifests[1][k] !== manifests[0][k]),
  [component],
);
const renderers = sources.map((root) => {
  const req = createRequire(join(root, component));
  // The two source copies share the checkout's React install. Also cover
  // the classic JSX transform when tsx loads a module outside its project.
  globalThis.React ??= req("react");
  equal(globalThis.React, req("react"));
  const { createElement } = globalThis.React;
  const { renderToStaticMarkup } = req("react-dom/server");
  const { TranscriptReview } = req("./ask-voice.tsx");
  return (heard) =>
    renderToStaticMarkup(
      createElement(TranscriptReview, { heard, scripted: false }),
    );
});
const rows = {};
for (const voice of ["gb", "us"]) {
  const recognition = data.inputs[voice].recognition;
  const t = {
    ...Object.fromEntries(utterances.map((u) => [u.id, u.text])),
    ...recognition.raw_differences,
  };
  equal(hash(JSON.stringify(t)), recognition.transcript_sha256);
  const changes = [];
  for (const [id, raw] of Object.entries(t)) {
    const [a, b] = renderers.map((f) => f(raw));
    const status = b.match(/role="status">([^<]*)<\/p>/)?.[1];
    assert(status?.endsWith("Nothing has been sent."));
    equal(
      b
        .match(/<textarea[^>]+>([^<]*)<\/textarea>/)?.[1]
        .replaceAll("&#x27;", "'"),
      raw,
    );
    if (a !== b) {
      equal(a.replace(before, after), b);
      equal(status, after);
      equal(
        [...b.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]),
        ["Type instead", "Cancel"],
      );
      changes.push(id);
    }
    if (id === "U12") {
      equal(
        status,
        "Remove private details to ask about visibility. Nothing has been sent.",
      );
      assert(/<button[^>]*disabled[^>]*>Ask<\/button>/.test(b));
    }
    if (id === "U13") {
      equal(
        status,
        "Type this change instead. Voice only checks visibility. Nothing has been sent.",
      );
      assert(!b.includes('type="submit"'));
    }
  }
  equal(changes, ["U03", "U53", "U54", "U56"]);
  rows[voice] = {
    checked: Object.keys(t).length,
    changed: changes,
    unchanged: 65 - changes.length,
  };
}
console.log(
  JSON.stringify(
    {
      source_manifests: pins,
      component_sha256: manifests.map((m) => m[component]),
      before,
      after,
      voices: rows,
    },
    null,
    2,
  ),
);
