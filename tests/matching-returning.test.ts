import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { collect } from "../scripts/matching-research/benchmark-returning";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";
import { ids } from "../scripts/matching-research/optional-fixtures";
import {
  arms,
  authorized,
  five,
  key,
  opening,
  replay,
} from "../scripts/matching-research/returning-model";
import {
  cases,
  design,
  groups,
  histories,
  inputs,
  masks,
  run,
} from "../scripts/matching-research/returning-replay";
import { sum } from "../scripts/matching-research/simulate";

test("the first opening is protected but the unoffered pair can take a later entrant's only option", () => {
  const f = five();
  for (const q of [f.fixed, f.returnAC, f.returnAB]) {
    expect(q.complete[0]).toEqual(["0/2", "1/3"]);
    expect(q.masked[0]).toEqual(["0/1", "2/3"]);
    expect(q.complete.flat()).toHaveLength(3);
    expect(q.masked.flat()).toHaveLength(3);
  }
  expect(f.initial?.lower).toBe(0.75);
  expect(f.available?.lower).toBe(1);
  expect(f.hidden).toEqual({ coverage: 0.5, lower: 0.5, upper: 1 });
  expect(f.fixed.complete[1]).toEqual(["0/4"]);
  expect(f.fixed.masked[1]).toEqual(["0/4"]);
  expect(f.returnAC.complete[1]).toEqual(["0/4"]);
  expect(f.returnAC.masked[1]).toEqual(["0/2"]);
  expect(f.returnAB.complete[1]).toEqual(["0/1"]);
  expect(f.returnAB.masked[1]).toEqual(["0/4"]);
});
test("rights on both sides are checked again before scoring any returning edge", () => {
  for (const side of ["left", "right"] as const)
    for (const denial of [
      { eligible: false },
      { reason: false },
      { pass: true },
      { block: true },
      { hold: true },
      { firm: false },
      { until: asOf },
    ])
      for (const k of arms) {
        const e = authorized({ a: 0, b: 1 }),
          m = fixture(1119000).people.slice(0, 2);
        Object.assign(e[side], denial);
        Object.defineProperty(m[1], "facts", {
          get: () => {
            throw new Error("FORBIDDEN_READ");
          },
        });
        expect(opening(m, [e], new Set(), asOf, 1, k).selected).toEqual([]);
        expect(
          opening(m, [authorized(e)], new Set([key(e)]), asOf, 1, k).selected,
        ).toEqual([]);
      }
});
test("a returning opportunity is removed by a prior offer, a new hold or a lapsed permission", () => {
  const p = fixture(1119000).people.slice(0, 3);
  const ab = authorized({ a: 0, b: 1 }),
    ac = authorized({ a: 0, b: 2 });
  const plan = replay(
    p,
    [
      [ab, ac],
      [ab, ac],
    ],
    1,
    "wait",
  );
  expect(plan.map((r) => r.selected.map(key))).toEqual([["0/1"], ["0/2"]]);
  for (const v of [{ hold: true }, { until: asOf + 7 * 86400000 }]) {
    const later = structuredClone(ac);
    Object.assign(later.right, v);
    expect(
      replay(
        p,
        [
          [ab, ac],
          [ab, later],
        ],
        1,
        "wait",
      )[1].graph,
    ).toEqual([]);
  }
});
test("the opening uses its own eligible roster and current evidence with no future or complete-twin selection", () => {
  const t = inputs(design.first),
    v = t.variants[2];
  for (const h of histories) {
    const p = run(t, v, h, 5, "protected");
    const early = replay(v.members, t[h].slice(0, 2), 5, "protected");
    expect(early).toEqual(p.rounds.slice(0, 2));
    const pairs = p.rounds.flatMap((r) => r.selected.map(key));
    expect(pairs.length).toBe(new Set(pairs).size);
    for (const r of p.rounds)
      expect(ids(r.selected).sort()).toEqual(ids(r.roster).sort());
  }
  expect(t.variants[1].affected).toEqual(t.variants[2].affected);
  expect(t.variants[1].affected).toEqual(t.variants[3].affected);
});
test("all paired panels retain all pools, count first versus repeat outcomes, and reconcile staffing and uncovered tails", () => {
  for (const s of ["ordinary", "constrained"] as const)
    for (const h of histories) {
      const p: ReturnType<typeof collect> = JSON.parse(
        readFileSync(
          new URL(
            `../resources/docs/matching-research/returning-${s}-${h}.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      );
      expect(p.design).toEqual(design);
      expect(p.example).toEqual(five());
      expect(p.panel.map((v) => v.mask)).toEqual(masks);
      for (const v of p.panel) {
        for (const k of arms) {
          const x = v.stats[k];
          assert.equal(x.minutes + p.minutesPerPair * x.unfilled, p.budget);
          assert.equal(x.teams, design.pools);
        }
        assert.equal(
          v.stats.protected.switches + v.stats.protected.abstained,
          v.stats.protected.eligible,
        );
        for (const [label, c] of Object.entries(v.comparisons)) {
          const a = c.access;
          assert.equal(a.all.people, design.pools * 40);
          assert.equal(a.masked.people, v.masked);
          assert(a.zero.people > 0);
          assert.equal(
            a.all.firstLoss,
            a.unmasked.firstLoss + a.masked.firstLoss,
          );
          if (v.mask === "complete" && label.endsWith("VsFull"))
            assert.equal(a.all.lost, 0);
          if (
            h === "fixed" &&
            label.startsWith("protected") &&
            label !== "protectedVsInterval"
          ) {
            assert.equal(a.all.lost + a.all.firstGain, 0);
            if (label === "protectedVsWait")
              assert.equal(a.all.directionalLoss, 0);
          }
          for (const g of groups) {
            const q = a[g];
            assert.equal(q.firstLoss, q.delayed + q.missed);
            assert.equal(q.firstGain, q.earlier + q.newOffer);
            assert.equal(
              q.lost,
              q.firstLoss + q.repeatOfferLost + q.advancedThenAbsent,
            );
            assert.equal(q.poolIncidence, q.affected / design.pools);
            assert(
              q.recovered + q.unresolved <= q.lost && q.affected <= q.exposed,
            );
            assert(q.lost >= q.repeated * 2);
          }
          for (const row of Object.values(c.examples)) {
            assert(row);
            assert.notDeepEqual(row.current, row.prior);
            if (row.loss !== null) assert(row.diverged <= row.loss);
          }
        }
      }
    }
});
test("reproduce a first-offer spillover in the saved pool and distinguish delay from disappearance", () => {
  const pool = inputs(1120010);
  const v = cases(pool, 5, "returning").find((r) => r.mask === "mismatches");
  assert(v);
  const c = v.comparisons.protectedVsFull;
  expect(c.examples.unmaskedFirst).toMatchObject({
    person: 19,
    masked: false,
    diverged: 0,
    priorOffers: [2],
    offers: [3],
  });
  expect(c.counts.unmasked).toMatchObject({
    firstLoss: 4,
    firstGain: 4,
    delayed: 2,
    missed: 2,
  });
  expect(
    sum(
      cases(pool, 5, "fixed").map(
        (t) => t.comparisons.protectedVsFull.counts.all.firstLoss,
      ),
    ),
  ).toBe(0);
});
