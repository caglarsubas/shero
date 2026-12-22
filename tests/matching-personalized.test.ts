import { expect, test } from "vitest";
import { allocate } from "../scripts/matching-research/allocator";
import { preferenceBenchmark } from "../scripts/matching-research/benchmark-preferences";
import {
  personalized,
  withinBatch,
  selectPairs,
} from "../scripts/matching-research/personalized";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";
import {
  direction,
  reciprocal,
  type Evidence,
  type Member,
} from "../scripts/matching-research/preferences";
import { pool } from "../scripts/matching-research/simulate";
import results from "../resources/docs/matching-research/preference-results.json";
import baseline from "../resources/docs/matching-research/results.json";

const grant: Evidence = {
  confirmedAt: 1,
  matchingAt: 2,
  matchingUntil: null,
  sourceExpiresAt: asOf + 100,
  revoked: false,
};
function profile(
  id: string,
  marriage: "Yes" | "No",
  children: "Yes" | "No",
): Member {
  return {
    id,
    revision: 1,
    facts: {
      marriage: { ...grant, value: marriage },
      children: { ...grant, value: children },
    },
    preferences: {
      owner: id,
      revision: 1,
      entries: {
        marriage: { ...grant, accepts: ["Yes"], weight: 3 },
        children: { ...grant, accepts: ["Yes"], weight: 1 },
      },
    },
  };
}
const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 },
  bd = { a: 1, b: 3 },
  cd = { a: 2, b: 3 };
test("confirmed partner priorities alone change ordering, while a self-description is never a request", () => {
  const a = profile("a", "Yes", "Yes"),
    b = profile("b", "No", "Yes"),
    c = profile("c", "Yes", "No");
  const rank = () => personalized([a, b, c], [ab, ac], 1, asOf);
  expect(rank()).toEqual([ac]);
  const entries = a.preferences?.entries;
  if (!entries?.marriage || !entries.children) throw Error("fixture");
  entries.marriage.weight = 1;
  entries.children.weight = 3;
  expect(rank()).toEqual([ab]);
  a.preferences = null;
  expect(direction(a, c, asOf)).toBeNull();
  expect(rank()).toEqual([ab]);
  expect(personalized([a, b, c], [ac], 1, asOf)).toEqual([ac]);
});

test("a skipped answer widens the interval while a skipped preference contributes no weight", () => {
  const a = profile("a", "Yes", "Yes"),
    b = profile("b", "Yes", "No");
  expect(direction(a, b, asOf)).toEqual({
    lower: 0.75,
    upper: 0.75,
    coverage: 1,
  });
  delete b.facts.children;
  expect(direction(a, b, asOf)).toEqual({
    lower: 0.75,
    upper: 1,
    coverage: 0.75,
  });
  delete b.facts.marriage;
  expect(reciprocal(a, b, asOf)).toMatchObject({
    scored: false,
    lower: 0,
    upper: 1,
    ab: { lower: 0, upper: 1, coverage: 0 },
  });
  b.facts.children = { ...grant, value: "No" };
  const pref = a.preferences?.entries.marriage;
  if (!pref) throw Error("fixture");
  for (const invalid of [
    { revoked: true },
    { matchingUntil: asOf },
    { sourceExpiresAt: asOf },
    { confirmedAt: null },
    { matchingAt: null },
    { confirmedAt: asOf + 1 },
    { matchingAt: asOf + 1 },
    { matchingAt: 0 },
    { sourceExpiresAt: NaN },
  ]) {
    Object.assign(pref, grant, invalid);
    expect(direction(a, b, asOf)).toEqual({ lower: 0, upper: 0, coverage: 1 });
  }
});

test("unknowns cannot leak into ranking, and loss of all grants restores protected wait order", () => {
  const { masked, people } = fixture(9);
  const edges = pool(9).fixed[0];
  const before = personalized(masked, edges, 5, asOf);
  for (const m of masked)
    for (const f of Object.values(m.facts)) {
      if (f?.revoked) f.value = f.value === "Yes" ? "No" : "Yes";
    }
  expect(personalized(masked, edges, 5, asOf)).toEqual(before);
  const wait = allocate(people.length, edges, 5, "preserveWait").map(
    ({ a, b }) => ({ a, b }),
  );
  expect(personalized(people, edges, 5, asOf + 90 * 86400000)).toEqual(wait);
  expect(
    personalized(
      people.map((p) => ({ ...p, preferences: null })),
      edges,
      5,
      asOf,
    ),
  ).toEqual(wait);
});

test("bad inputs cannot manufacture evidence or create ineligible slots", () => {
  const a = profile("a", "Yes", "Yes"),
    b = profile("b", "Yes", "No");
  const pref = a.preferences?.entries.children;
  if (!pref) throw Error("fixture");
  for (const weight of [0, NaN, 6, 1.5]) {
    pref.weight = weight;
    expect(() => direction(a, b, asOf)).toThrow("INVALID_PARTNER_PREFERENCE");
  }
  pref.weight = 1;
  pref.accepts = ["Tuesday"];
  expect(() => direction(a, b, asOf)).toThrow("INVALID_PARTNER_PREFERENCE");
  expect(() => personalized([a, a], [ab], 1, asOf)).toThrow("DUPLICATE_MEMBER");
  expect(() =>
    selectPairs(2, [{ ...ab, lower: 0.8, upper: 0.2, scored: true }], 1),
  ).toThrow("INVALID_FIT");
  expect(() => withinBatch([a, b], [], [ab], asOf)).toThrow("INVALID_BATCH");
});

test("guarded swaps improve all four directions or keep the incumbent when one loses or is unknown", () => {
  const a = profile("a", "Yes", "Yes"),
    b = profile("b", "No", "No"),
    c = profile("c", "Yes", "Yes"),
    d = profile("d", "No", "No");
  for (const m of [b, d])
    for (const p of Object.values(m.preferences?.entries ?? {}))
      p.accepts = ["No"];
  const rerank = () =>
    withinBatch([a, b, c, d], [ab, ac, bd, cd], [ab, cd], asOf, true);
  expect(rerank()).toEqual([ac, bd]);
  d.preferences = null;
  expect(rerank()).toEqual([ab, cd]);
  d.preferences = profile("d", "No", "No").preferences;
  expect(rerank()).toEqual([ab, cd]);
});

test("all paired benchmarks reproduce, retaining the exact original wait-based access results", () => {
  const actual = preferenceBenchmark();
  expect(actual).toEqual(results);
  for (const [i, s] of actual.scenarios.entries()) {
    for (const r of s.results.slice(0, 4)) {
      expect(
        baseline.scenarios[i].results.find((row) => row.policy === r.policy),
      ).toMatchObject({
        meanPeople: r.meanPeople,
        meanOldestTenInFirst: r.meanOldestTenInFirst,
        oneOptionServedShare: r.oneOptionShare,
      });
    }
    expect(s.safeSwapsMinusCurrent).toMatchObject({
      gained: 0,
      lost: 0,
      later: 0,
      earlier: 0,
      worse: 0,
    });
  }
}, 60000);
