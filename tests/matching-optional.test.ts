import type { collectBalanced } from "../scripts/matching-research/benchmark-optional-weight";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { waitReference } from "../scripts/matching-research/allocator";
import {
  design,
  estimate,
  type report,
} from "../scripts/matching-research/benchmark-optional";
import {
  arrival,
  checks,
  illustration,
  masks,
  tape,
} from "../scripts/matching-research/optional-fixtures";
import {
  candidates,
  choose,
  compare,
  policies,
  rating,
  review,
  rules,
} from "../scripts/matching-research/optional-model";
import {
  groups,
  paired,
  simulate,
} from "../scripts/matching-research/optional-replay";
import { asOf } from "../scripts/matching-research/preference-fixtures";
import { personalized } from "../scripts/matching-research/personalized";
import { topics } from "../scripts/matching-research/preferences";
import { n } from "../scripts/matching-research/simulate";

test("withholding two mismatches changes the observed order in either orientation while overlapping intervals abstain", () => {
  const t = checks();
  expect(t.full).toEqual(t.restored);
  expect(t.full.observed).toBe(0.5);
  expect(t.full.observedChoice).toBe(2);
  expect(t.hiddenMismatch.ab).toEqual({ lower: 0.5, upper: 1, coverage: 0.5 });
  expect(t.hiddenMismatch.observed).toBe(1);
  expect(t.hiddenMismatch.observedChoice).toBe(1);
  expect(t.hiddenMismatch.strictFloor).toBe(false);
  expect(t.hiddenMatch.observed).toBe(0);
  for (const v of [t.full, t.hiddenMismatch, t.hiddenMatch, t.restored]) {
    expect(v.mirror).toEqual({ ab: v.ba, ba: v.ab, observed: v.observed });
  }
  const { members, graph } = illustration();
  for (const k of topics.slice(2)) members[1].facts[k].revoked = true;
  const [a, b] = candidates(members, graph, asOf);
  const order = (r: typeof rules.interval) =>
    compare(rating(a, r).value, rating(b, r).value);
  expect(order(rules.observed50)).toBe(1);
  expect(order(rules.observed75)).toBe(0);
  expect(order(rules.interval)).toBe(0);
  expect(order(rules.separated50)).toBe(0);
  expect(choose(3, [a, b], 1, "observed75")).toEqual([{ a: 0, b: 1 }]);
});
test("stale optional grants change the decision after a fresh review and only a missing required fact removes a link", () => {
  const t = checks();
  for (const changed of [t.expired, t.revoked]) {
    expect(changed.edges).toEqual(t.preview.edges);
    expect(changed.changed).toBe(true);
    expect(changed.batch).toEqual([{ a: 0, b: 1 }]);
  }
  expect(t.firmBefore.edges).toEqual(t.preview.edges);
  expect(t.missingFirm.edges).toEqual([{ a: 0, b: 2 }]);
  expect(t.missingFirm.changed).toBe(true);
});
test("unavailable facts, unapproved explanations and disallowed edges cannot be inspected for rankings", () => {
  const { members, graph } = illustration();
  const f = members[1].facts.children;
  f.revoked = true;
  Object.defineProperty(f, "value", {
    get: () => {
      throw new Error("READ_REVOKED");
    },
  });
  expect(() => review(members, graph, asOf, "observed50", 1)).not.toThrow();
  Object.defineProperty(members[1], "facts", {
    get: () => {
      throw new Error("READ_EXCLUDED");
    },
  });
  graph[0].reason = false;
  expect(review(members, graph, asOf, "interval", 1).edges).toEqual([
    { a: 0, b: 2 },
  ]);
  graph[0].reason = true;
  graph[0].allowed = false;
  expect(review(members, graph, asOf, "observed50", 1).batch).toEqual([
    { a: 0, b: 2 },
  ]);
});
test("an independent coverage failure on either side preserves the wait path", () => {
  const { members, graph } = illustration();
  const { bounds } = candidates(members, graph, asOf)[0];
  for (const sign of ["ab", "ba"] as const) {
    const b = { ...bounds, [sign]: { lower: 0.4, coverage: 0.4, upper: 1 } };
    for (const k of [rules.observed50, rules.separated50, rules.fitAndCoverage])
      expect(rating({ a: 0, b: 1, bounds: b }, k).value).toMatchObject({
        scored: false,
        lower: 0,
        upper: 1,
      });
  }
});
test("masks remain global and equal in count under identical calendars, and previous selectors agree", () => {
  for (const i of [1100000, 1101000]) {
    const t = tape(i);
    expect(t.views.map((v) => v.mask)).toEqual(masks);
    const pairs = t.graphs.flat().map((e) => e.a * n + e.b);
    expect(new Set(pairs).size).toBe(pairs.length);
    for (const v of t.views) {
      const a = v.affected;
      expect(a.length).toBe(v.mask === "complete" ? 0 : t.size);
      for (const [j, p] of v.members.entries()) {
        assert.equal(Object.keys(p.facts).length, a.includes(j) ? 2 : 4);
        if (!a.includes(j)) continue;
        if (v.mask.startsWith("single/")) assert(t.single[j]);
        if (v.mask.startsWith("sole/"))
          assert.equal(t.degree[arrival(j)][j], 1);
      }
      const graph = t.graphs[1],
        opts = candidates(v.members, graph, asOf);
      expect(choose(n, opts, 5, "wait")).toEqual(
        waitReference(n, graph, 5).batch,
      );
      expect(choose(n, opts, 5, "interval")).toEqual(
        personalized(v.members, graph, 5, asOf),
      );
    }
  }
});
test("distinct and repeated missed openings track the first subsequent offer including the boundary at day 28", () => {
  const t = tape(1100000);
  const before = Array(n).fill(0),
    after = Array(n).fill(0);
  before[0] = 3;
  before[1] = 1;
  before[2] = 1;
  after[0] = 16;
  after[1] = 32;
  after[2] = 8;
  const c = paired(t, after, before, []).all;
  expect(c).toMatchObject({
    firstLoss: 3,
    lost: 4,
    repeated: 1,
    byFourth: 1,
    recovered: 2,
    day28: 2,
    unresolved: 1,
  });
  expect(estimate([0, 0], [0, 0])).toBeNull();
  expect(estimate([1, 3], [2, 2])).toMatchObject({ value: 1, se: 0.5 });
});
test("audit the complete comparison, independent minutes, paired counts, group denominators and the zero-option path", () => {
  const saved: ReturnType<typeof report> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/optional-results.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  expect(saved.design).toEqual(design);
  expect(saved.checks).toEqual(checks());
  for (const s of [saved.ordinary, saved.constrained]) {
    expect(s.identicalTeams).toBe(s.pools);
    expect(s.result).toHaveLength(policies.length * masks.length);
    const example = simulate(s.first, s.capacity);
    expect(
      example.results.every(
        (r) => r.metrics.minutes === example.results[0].metrics.minutes,
      ),
    ).toBe(true);
    const reference = s.result[0];
    for (const v of s.result) {
      assert.equal(v.minutes, s.minutes);
      assert.equal(v.reviews, reference.reviews);
      const full = s.result.find((t) => t.k === v.k && t.mask === "complete");
      assert(full);
      if (v.k === "wait") assert.equal(v.full.access.all.lost, 0);
      if (v.k === "interval" || v.k.startsWith("separated"))
        assert.equal(v.rank.overlapPreferences + v.rank.reversals, 0);
      for (const [x, y] of [
        [v.full, full],
        [v.wait, reference],
      ] as const) {
        const a = x.access.all;
        assert.equal(a.people, n * s.pools);
        assert.equal(a.gained, a.lost);
        assert.equal(a.distinctGain - a.distinctLoss, v.distinct - y.distinct);
        assert.equal(a.waitLoss - a.waitGain, v.waits - y.waits);
        assert.equal(a.soleLoss - a.soleGain, v.missSole - y.missSole);
        assert.equal(
          x.access.masked.people,
          v.mask === "complete" ? 0 : s.maskSize,
        );
        assert(x.access.zero.people > 0);
        for (const key of groups) {
          const g = x.access[key];
          assert.equal(g.recovered, g.day28);
          assert.equal(g.firstLoss, g.recovered + g.unresolved);
          assert(g.repeated <= g.firstLoss && g.byFourth <= g.recovered);
          assert.equal(g.sparseRecovery, g.lossPools < 30);
        }
      }
    }
  }
}, 120000);
test("equal weight at the reference partner remains distinct from every other chooser's missing weight", () => {
  const saved: ReturnType<typeof report> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/optional-results.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const s of ["ordinary", "constrained"] as const) {
    const v: ReturnType<typeof collectBalanced> = JSON.parse(
      readFileSync(
        new URL(
          `../resources/docs/matching-research/optional-weight-${s}.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    );
    expect(v.work.minutes).toBe(saved[s].minutes);
    expect(v.work.identicalTeams).toBe(saved[s].pools);
    for (const mask of masks.slice(1)) {
      expect(v.balanced[mask].anchor).toEqual([0, 0, v.work.maskSize, 0, 0]);
      for (const [histogram, runs] of [
        [v.base, saved[s]],
        [v.balanced, v.work],
      ] as const) {
        const h = histogram[mask];
        const row = runs.result.find(
          (x) => x.mask === mask && x.k === "observed50",
        );
        assert(row);
        const m = row.rank;
        assert.equal(
          h.anchor.reduce((a, b) => a + b, 0),
          runs.maskSize,
        );
        for (const [vec, raw] of [
          [h.left, m.ab],
          [h.right, m.ba],
        ] as const) {
          assert.equal(
            vec.reduce((a, b, i) => a + 10 * (i + 3) * b, 0),
            m.edges * 100 - raw,
          );
        }
        assert.equal(h.left[3] + h.left[4], m.abstainLeft);
        assert.equal(h.right[3] + h.right[4], m.abstainRight);
        assert(h.reversals <= h.comparisons && h.reversals <= m.reversals);
        assert(m.abstained <= m.abstainLeft + m.abstainRight);
        assert.equal(row.minutes, saved[s].minutes);
        assert.equal(row.full.access.all.gained, row.full.access.all.lost);
      }
    }
  }
});
