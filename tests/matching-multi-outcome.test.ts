import assert from "node:assert/strict";
import { test, expect } from "vitest";
import { waitReference } from "../scripts/matching-research/allocator";
import { fitCalibrator } from "../scripts/matching-research/calibration";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import {
  current,
  observe,
  sample,
  referenceSample,
} from "../scripts/matching-research/multi-evaluation";
import {
  outcomeWorld,
  samples,
} from "../scripts/matching-research/multi-fixtures";
import type { LanguageScorer } from "../scripts/matching-research/multi-language";
import {
  fitOutcomes,
  predictOffer,
  multiMatching,
  offerInputs,
  readinessInput,
} from "../scripts/matching-research/multi-outcome";
import corpus from "../scripts/matching-research/multi-pilot/cases.json";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";

test("pool ranges and whole wording families are disjoint", () => {
  const used = new Set<string>();
  let end = 0;
  for (const split of ["train", "calibration", "test"] as const) {
    const { first, pools, styles } = samples[split];
    expect(first).toBeGreaterThanOrEqual(end);
    end = first + pools;
    expect(() => outcomeWorld(split, pools, "correlated", 3)).toThrow(
      "INVALID_POOL",
    );
    const pool = outcomeWorld(split, 0, "correlated", 3);
    const seen = new Set<string>();
    for (const [t, week] of pool.visible.entries()) {
      for (const note of week.members) seen.add(note);
      for (const { a, b } of pool.w.tape.weeks[t].edges)
        seen.add(week.pair(b, a));
    }
    const expected = corpus.cases
      .filter((c) => styles.some((i) => i === Number(c.id[1])))
      .map((c) => c.state);
    expect(seen).toEqual(new Set(expected));
    for (const text of seen) {
      expect(used.has(text)).toBe(false);
      used.add(text);
    }
  }
  expect(used.size).toBe(66);
});

test("unrelated notes change inputs while preserving every potential outcome", () => {
  const normal = outcomeWorld("test", 3, "correlated", 3);
  const control = outcomeWorld("test", 3, "correlated", 3, true);
  expect(normal.w.tape).toEqual(control.w.tape);
  expect(normal.visible[0].members).not.toEqual(control.visible[0].members);
  let different = 0;
  for (const [t, week] of normal.w.tape.weeks.entries()) {
    for (const { a, b } of week.edges) {
      expect(normal.resolve(t, a, b)).toBe(control.resolve(t, b, a));
      if (normal.visible[t].pair(a, b) !== control.visible[t].pair(a, b))
        different++;
    }
  }
  expect(different).toBeGreaterThan(0);
});

test("only observed outcomes are labeled and pending renewals are censored at the horizon", () => {
  const pool = outcomeWorld("train", 3, "correlated", 5);
  const decisions: Snapshot[] = [];
  const history = replay(
    pool.w.tape,
    5,
    (s) => {
      decisions.push(s);
      return s.reference;
    },
    pool.resolve,
  );
  const data = sample();
  observe(data, pool, decisions, history);
  const { rows } = data;
  const outcomes = history.rounds.flatMap((r, t) =>
    r.selected.map(({ a, b }) => pool.resolve(t, b, a)),
  );
  expect(rows.acceptance.map((x) => x.label)).toEqual(
    outcomes.map((o) => o !== "declined"),
  );
  expect(rows.cancellation.map((x) => x.label)).toEqual(
    outcomes.filter((o) => o !== "declined").map((o) => o === "cancelled"),
  );
  expect(rows.meeting.map((x) => x.label)).toEqual(
    outcomes.map((o) => o === "met"),
  );
  const pending = decisions
    .slice(0, -1)
    .flatMap((s) =>
      s.ids
        .filter((i) => history.completed[i] !== s.week)
        .map((id) => decisions[s.week + 1].ids.includes(id)),
    );
  expect(rows.readiness.map((x) => x.label)).toEqual(pending);
  const s = decisions[0];
  const evidence = current(pool, s);
  const { a, b } = s.edges[0];
  const before = offerInputs(evidence, a, b);
  pool.w.tape.weeks[1].reconfirmed = [];
  pool.w.tape.weeks[0].cancellations = s.ids;
  expect(offerInputs(current(pool, s), a, b)).toEqual(before);
  expect(offerInputs(evidence, b, a)).toEqual(before);
});

test("current free text affects partner choice only inside the protected graph", () => {
  const models = fitOutcomes(
    referenceSample("train", 5),
    referenceSample("calibration", 5),
  );
  const model = models.find((m) => m.name === "laya");
  assert(model);
  const ids = [0, 1, 2, 3];
  const edges = ids.flatMap((a) => ids.slice(a + 1).map((b) => ({ a, b })));
  const reference = waitReference(4, edges, 2).batch;
  const s = {
    week: 0,
    ids,
    waits: ids.map(() => 400),
    edges,
    reference,
    capacity: 2,
    deferred: [],
  };
  const f = fixture(0);
  const evidence = {
    people: f.people.slice(0, 4),
    signals: ids.map(() => ({ group: 1, constrained: true })),
    notes: ids.map(() => "I will check in again next week."),
    pair: (a: number, b: number) =>
      b - a === 2 ? "We can both walk over." : "My shift may change.",
    now: asOf,
  };
  const prior = ids.map(() => ({ misses: 0, outside: 0, noOption: 0 }));
  const guard = fitCalibrator(1000, 2);
  const score: LanguageScorer = (text, target) => {
    const p =
      target === "acceptance"
        ? 0.8
        : target === "cancellation"
          ? 0.25
          : text.startsWith("We can")
            ? 0.95
            : 0.02;
    return [p, 0.4, 0.5];
  };
  const good = offerInputs(evidence, 0, 2, score),
    bad = offerInputs(evidence, 0, 1, score);
  assert(good && bad);
  expect(predictOffer(model, "raw", good).bounded).toBeCloseTo(0.6);
  expect(predictOffer(model, "raw", bad).bounded).toBeCloseTo(0.02);
  expect(
    multiMatching(s, evidence, prior, guard, model, { scale: "raw", score }),
  ).toEqual([
    { a: 0, b: 2 },
    { a: 1, b: 3 },
  ]);
  // The alternative increases average utility but raises the cancellation
  // prediction for a reference member, even though the historical odds tie.
  const riskier: LanguageScorer = (text, target) =>
    target === "cancellation" && text.startsWith("We can")
      ? [0.35, 0.4, 0.5]
      : score(text, target);
  expect(
    multiMatching(s, evidence, prior, guard, model, {
      scale: "raw",
      score: riskier,
    }),
  ).not.toEqual(reference);
  expect(
    multiMatching(s, evidence, prior, guard, model, {
      scale: "raw",
      protectForecast: true,
      score: riskier,
    }),
  ).toEqual(reference);
  const optOut = { ...evidence, people: f.optOut.slice(0, 4) };
  expect(
    offerInputs(optOut, 0, 2, () => {
      throw new Error("must skip");
    }),
  ).toBeNull();
  expect(
    multiMatching(s, optOut, prior, guard, model, { scale: "raw", score }),
  ).toEqual(reference);
  expect(() =>
    readinessInput(evidence.signals[0], "", () => [0.5, 0.3, NaN]),
  ).toThrow("INVALID_LANGUAGE_SCORES");
});
