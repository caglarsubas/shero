// Use the exact member turns, including the repetition across stress controls.
// The fictional account, its already reviewed facts, refreshes and UI choices
// are setup, not sentences for the speaker to dictate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { needsRead } from "../suite/rules.mjs";
export const dir = import.meta.dirname;
// Three changed synthetic questions only. This separate diagnostic is
// reproducible without a speech recognizer or a live model.
export const substitutions = {
  U07: "Good folks tell how far I travel.",
  U08: "Good folks tell that I jog.",
  U48: "Is my jog invisible?",
};
export const hash = (x) => createHash("sha256").update(x).digest("hex");
export const read = (f) => readFileSync(join(dir, "..", f), "utf8");
const pinned = {
  "suite/cases.json":
    "91fa8fee57677c67bdad4f94ab46a47dd05372cbf3ef2c164810ffd1ab26db07",
  "suite/evaluate.mjs":
    "c9e5a33e912c482423639ef72bb9ae22a799020b77c94174430d2be18e92715a",
  "suite/isolated.mjs":
    "47498ad919fe824069eb3c81260b202dd636c47d7c684ab00f89758846fbe7d5",
  "suite/rules.mjs":
    "340cd540e590265ef4cbca6e4c8324730deadaa2554665487b8dc35d91726f15",
  "routing/cases.json":
    "4645d5fda4b94734336049fb69e8d8d8dcb4ba9e0dbfa6dead986bd51933bd6d",
  "routing/evaluate.mjs":
    "67ddfe8cd584b723597561f61038a75fe01011b17e5714ef849570256c1b0bea",
  "routing/review-checks.mjs":
    "29ea215a283864ce91895966f589ca5a7e4ac5b73d7ad8b8687496ad37b15b83",
  "verification/77169ac.json":
    "beda73d277ab24a22b870df0518195940c22aabf34cdda9dc40f43127c2450ad",
};
for (const [p, h] of Object.entries(pinned)) assert.equal(hash(read(p)), h, p);
export const baseline = JSON.parse(read("verification/77169ac.json"));
export const suite = JSON.parse(read("suite/cases.json"));
export const routing = JSON.parse(read("routing/cases.json"));
export const review = JSON.parse(
  read("routing/review-checks.mjs")
    .split("const checks = ")[1]
    .split(";\n")[0]
    .replace(/,\s*\]$/u, "]"),
);
const turns = {};
for (const g of suite.groups)
  for (const c of g.cases)
    for (const [id, ...lines] of c.variants) {
      if (g.id === "G3" && needsRead(c.check)) lines.unshift(suite.visibility);
      if (c.check === "revoke") lines.push("Change that.", suite.visibility);
      turns[id] = lines;
    }
for (const [id, kind, mode, line, purpose] of routing) {
  const lines = [line];
  if (kind === "commute")
    lines.push(
      "Make that 20 minutes.",
      "My commute.",
      "Make my travel limit 20 minutes.",
    );
  if (kind === "date") lines.push("Make that 20 minutes.");
  if (kind === "running" && mode !== "cancel")
    lines.push("Change that.", purpose === "matching" ? "Matching" : "Sharing");
  if (kind === "withdraw") lines.push("Change that.");
  turns[id] = lines;
}
for (const [id, , text] of review) turns[id] = [text];
export const expected = [
  ...baseline.original.rows,
  ...baseline.routing.rows,
  ...baseline.direct_review.rows,
];
assert.deepEqual(
  Object.keys(turns),
  expected.map((r) => r.id),
);
assert.equal(expected.length, 79);
export function spoken(text) {
  return text
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .replace(/\bmins?\b/gi, "minutes")
    .replace(/ROUTE-X/g, "route ex")
    .replace(/[.?!]$/, "")
    .trim();
}
const short = JSON.parse(read("live/short.json"));
const known = [...new Set(Object.values(turns).flat().map(spoken))];
assert(short.length === 15 && short.every((s) => known.includes(spoken(s))));
const inventory = [...new Set([...short.map(spoken), ...known])];
const identify = (t) =>
  "U" + String(inventory.indexOf(spoken(t)) + 1).padStart(2, "0");
export const table = Object.fromEntries(
  Object.entries(turns).map(([id, lines]) => [id, lines.map(identify)]),
);
export const lookup = Object.fromEntries(
  Object.values(turns)
    .flat()
    .map((t) => [t, identify(t)]),
);
export const utterances = inventory.map((spokenText, i) => {
  const id = identify(spokenText);
  const raw = Object.entries(lookup)
    .filter(([, v]) => v === id)
    .map(([k]) => k);
  return {
    id,
    text: spokenText + (raw.some((t) => t.endsWith("?")) ? "?" : "."),
    cases: Object.keys(table).filter((k) => table[k].includes(id)),
  };
});
assert(!Object.values(lookup).includes("U00"));
assert.equal(utterances.length, 65);
assert.equal(Object.values(table).flat().length, 140);
assert.equal(
  Object.values(table).filter((turn) =>
    turn.every((u) => Number(u.slice(1)) <= 15),
  ).length,
  22,
);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify({ utterances, table }));
