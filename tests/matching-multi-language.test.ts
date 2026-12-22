import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  cachedLanguageScores,
  languageScores,
  providers,
  type LanguageScorer,
  type Target,
} from "../scripts/matching-research/multi-language";

const read = (name: string) =>
  readFileSync(
    new URL(
      `../scripts/matching-research/multi-pilot/${name}.json`,
      import.meta.url,
    ),
  );
const raw = read("cases");
const data: {
  questions: Record<Target, string>;
  cases: { id: string; state: string; targets: Target[] }[];
} = JSON.parse(raw.toString());
const first = data.cases[0];
const target = first.targets[0];

function fixture(name: string): {
  inputSha256: string;
  scores: Record<string, Record<string, unknown>>;
} {
  return JSON.parse(read(name).toString());
}
const fixtures = {
  laya: fixture("laya"),
  semif: fixture("semif"),
  decider: fixture("alternative"),
};

test("each synthetic note and question returns the three recorded scores in provider order", () => {
  expect(providers).toEqual(["laya", "semif", "decider"]);
  expect(createHash("sha256").update(raw).digest("hex")).toBe(
    "50bfaa48ab6bfab10fb6dac0ec6493dc6b4ba6882c43b1272c794b5a3a96711e",
  );
  const counts = { readiness: 0, acceptance: 0, cancellation: 0, meeting: 0 };
  for (const { id, state, targets } of data.cases) {
    for (const t of targets) {
      counts[t]++;
      expect(languageScores(state, t)).toEqual(
        providers.map((p) => fixtures[p].scores[id][t]),
      );
    }
  }
  expect(counts).toEqual({
    readiness: 18,
    acceptance: 48,
    cancellation: 48,
    meeting: 48,
  });
});

test("lookup requires the exact state and an applicable question", () => {
  for (const text of [first.id, `${first.state} `, "", "toString"])
    expect(() => languageScores(text, target)).toThrow(
      "UNKNOWN_LANGUAGE_INPUT",
    );
  expect(() => languageScores(first.state, "meeting")).toThrow(
    "UNKNOWN_LANGUAGE_INPUT",
  );
});

test("the cache takes a snapshot and returns a fresh score vector", () => {
  const copy = structuredClone(fixtures);
  copy.laya.scores[first.id][target] = 0;
  copy.semif.scores[first.id][target] = 1;
  const score: LanguageScorer = cachedLanguageScores(raw, copy);
  const expected = [0, 1, fixtures.decider.scores[first.id][target]];
  expect(score(first.state, target)).toEqual(expected);
  copy.laya.scores[first.id][target] = 0.5;
  score(first.state, target).fill(0.5);
  expect(score(first.state, target)).toEqual(expected);
});

test("a changed manifest or provider identity invalidates the entire cache", () => {
  expect(() =>
    cachedLanguageScores(Buffer.concat([raw, Buffer.from("\n")]), fixtures),
  ).toThrow("MANIFEST_MISMATCH");
  for (const p of providers) {
    const load = (change: Record<string, unknown>) =>
      cachedLanguageScores(raw, {
        ...fixtures,
        [p]: { ...fixtures[p], ...change },
      });
    expect(() => load({ inputSha256: "" })).toThrow("MANIFEST_MISMATCH");
    for (const change of [
      { synthetic: false },
      { provider: "unknown" },
      { model: "other" },
      { revision: "main" },
    ])
      expect(() => load(change)).toThrow("INVALID_PROVIDER");
  }
});

test("each provider must cover exactly the requested cases and targets with finite probabilities", () => {
  for (const p of providers) {
    const copy = structuredClone(fixtures);
    const scores = copy[p].scores;
    const load = () => cachedLanguageScores(raw, copy);
    const values = scores[first.id];
    for (const bad of [-0.1, 1.1, NaN, Infinity, null, false, "0.5"]) {
      values[target] = bad;
      expect(load).toThrow("INVALID_SCORE");
    }
    delete values[target];
    expect(load).toThrow("INVALID_TARGET_SCORES");
    values[target] = 0;
    values.meeting = 1;
    expect(load).toThrow("INVALID_TARGET_SCORES");
    delete values.meeting;
    scores.extra = {};
    expect(load).toThrow("INVALID_CASE_SCORES");
    delete scores.extra;
    delete scores[first.id];
    expect(load).toThrow("INVALID_CASE_SCORES");
  }
});

test("ambiguous or incomplete manifests fail before scores are read", () => {
  const load = (change: Record<string, unknown>) =>
    cachedLanguageScores(
      Buffer.from(JSON.stringify({ ...data, ...change })),
      fixtures,
    );
  expect(() => load({ synthetic: false })).toThrow("INVALID_MANIFEST");
  expect(() => load({ questions: { ...data.questions, meeting: "" } })).toThrow(
    "INVALID_MANIFEST",
  );
  expect(() =>
    load({ questions: { ...data.questions, meeting: "Will they accept?" } }),
  ).toThrow("QUESTION_MISMATCH");
  for (const change of [
    { id: first.id },
    { state: first.state },
    { targets: [target, target] },
    { targets: ["wrong"] },
  ])
    expect(() =>
      load({ cases: [first, { ...data.cases[1], ...change }] }),
    ).toThrow("INVALID_CASE");
  expect(() => load({ cases: [first] })).toThrow("MISSING_TARGET");
});
