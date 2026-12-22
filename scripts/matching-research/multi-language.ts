import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import corpus from "./multi-pilot/cases.json";

export const targets = [
  "readiness",
  "acceptance",
  "cancellation",
  "meeting",
] as const;
export type Target = (typeof targets)[number];
export const providers = ["laya", "semif", "decider"] as const;
type Provider = (typeof providers)[number];

// An in-process scorer can implement this contract using the same provider
// order. The simulator supplies only the note and the question it needs.
export type LanguageScorer = (text: string, target: Target) => number[];

const expected = {
  laya: ["convaiinnovations/laya", "1c5edc17a7acd8701df6fc341c0d179f1c62c982"],
  semif: ["Qwen/Qwen3.5-4B", "851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a"],
  decider: [
    "perplexity-ai/pplx-decider-flash-v1.3",
    "3df8d577c17facbdc995536bfb65785f1582a1e6",
  ],
} as const;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(
  value: unknown,
  keys: readonly string[],
): value is Record<string, unknown> {
  return (
    record(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function target(value: unknown): value is Target {
  return targets.some((t) => value === t);
}

function cases(bytes: Uint8Array) {
  const input: unknown = JSON.parse(Buffer.from(bytes).toString("utf8"));
  if (
    !record(input) ||
    input.synthetic !== true ||
    !Array.isArray(input.cases) ||
    !input.cases.length ||
    !exactKeys(input.questions, targets) ||
    !Object.values(input.questions).every(text)
  )
    throw new Error("INVALID_MANIFEST");
  const questions = input.questions;
  if (targets.some((t) => questions[t] !== corpus.questions[t]))
    throw new Error("QUESTION_MISMATCH");
  const ids = new Set<string>();
  const states = new Set<string>();
  const seen = new Set<Target>();
  const rows = input.cases.map((row: unknown) => {
    if (
      !record(row) ||
      !text(row.id) ||
      ids.has(row.id) ||
      !text(row.state) ||
      states.has(row.state) ||
      !Array.isArray(row.targets) ||
      !row.targets.length ||
      !row.targets.every(target) ||
      new Set(row.targets).size !== row.targets.length
    )
      throw new Error("INVALID_CASE");
    ids.add(row.id);
    states.add(row.state);
    for (const t of row.targets) seen.add(t);
    return { id: row.id, state: row.state, targets: row.targets };
  });
  if (seen.size !== targets.length) throw new Error("MISSING_TARGET");
  return rows;
}

export function cachedLanguageScores(
  manifestBytes: Uint8Array,
  fixtures: Record<Provider, unknown>,
): LanguageScorer {
  const digest = createHash("sha256").update(manifestBytes).digest("hex");
  const rows = cases(manifestBytes);
  const ids = rows.map((r) => r.id);
  const outputs = providers.map((provider) => {
    const f = fixtures[provider];
    const [model, revision] = expected[provider];
    if (
      !record(f) ||
      f.synthetic !== true ||
      f.provider !== provider ||
      f.model !== model ||
      f.revision !== revision
    )
      throw new Error("INVALID_PROVIDER");
    if (f.inputSha256 !== digest) throw new Error("MANIFEST_MISMATCH");
    if (!exactKeys(f.scores, ids)) throw new Error("INVALID_CASE_SCORES");
    return f.scores;
  });
  const byState = new Map<string, Map<Target, number[]>>();
  for (const row of rows) {
    const scores = outputs.map((output) => {
      const values = output[row.id];
      if (!exactKeys(values, row.targets))
        throw new Error("INVALID_TARGET_SCORES");
      return values;
    });
    const vectors = new Map<Target, number[]>();
    for (const t of row.targets) {
      vectors.set(
        t,
        scores.map((values) => {
          const p = values[t];
          if (typeof p !== "number" || !Number.isFinite(p) || p < 0 || p > 1)
            throw new Error("INVALID_SCORE");
          return p;
        }),
      );
    }
    byState.set(row.state, vectors);
  }
  return (state, t) => {
    const values = byState.get(state)?.get(t);
    if (!values) throw new Error("UNKNOWN_LANGUAGE_INPUT");
    return [...values];
  };
}

export function loadCache(
  folder: "multi-pilot" | "adaptive-pilot" = "multi-pilot",
) {
  const read = (name: string) =>
    readFileSync(new URL(`./${folder}/${name}.json`, import.meta.url));
  const fixture = (name: string): unknown =>
    JSON.parse(read(name).toString("utf8"));
  return cachedLanguageScores(read("cases"), {
    laya: fixture("laya"),
    semif: fixture("semif"),
    decider: fixture("alternative"),
  });
}

let cached: LanguageScorer | undefined;
export function languageScores(text: string, target: Target): number[] {
  cached ??= loadCache();
  return cached(text, target);
}
