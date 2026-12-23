import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import {
  audit,
  collect,
  matchedTrace,
  summarize,
  traceSummary,
} from "../scripts/matching-research/benchmark-continuation";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import { loadModel as loadPrior } from "../scripts/matching-research/claimant-model";
import {
  arms,
  nine,
  panels,
  primary,
  references,
  simulate,
  type Panel,
  type Counts,
} from "../scripts/matching-research/continuation-panels";
import { loadModel } from "../scripts/matching-research/continuation-model";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { loadModel as loadPaired } from "../scripts/matching-research/paired-model";
import { loadModel as loadPrevious } from "../scripts/matching-research/selective-model";
import { policy } from "../scripts/matching-research/selective-panels";
import { draws, sum } from "../scripts/matching-research/simulate";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";

const read = (k: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/continuation-${k}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("nine equal workloads and deterministic priorities agree with exhaustive enumeration", () => {
  const rnd = draws("continuation/exhaustive", 27);
  for (let trial = 0; trial < 90; trial++) {
    const n = 2 + rnd(9),
      order = Array.from({ length: n }, (_, i) => (i + trial) % n);
    const rows = order.map(() =>
      Array.from({ length: 9 }, () => rnd(5) + Number(trial % 3 !== 0)),
    );
    if (trial % 2 === 0) {
      rows[0] = rows[0].map((n) => n + 1);
      rows[1] = rows[0].map((n) => 7 - n);
    }
    let best = 0,
      mask = 0;
    for (let m = 1; m < 2 ** n; m++) {
      const group = order
        .filter((_, i) => m & (1 << (n - i - 1)))
        .map((i) => rows[i]);
      if (group.length < best || group.some((c) => c.includes(0))) continue;
      if (
        new Set(rows[0].map((_, k) => sum(group.map((c) => c[k])))).size === 1
      ) {
        best = group.length;
        mask = m;
      }
    }
    const s = commonCosts(rows, order, 9);
    expect(s.filter(Boolean)).toHaveLength(best);
    expect(order.reduce((n, i) => n * 2 + Number(s[i]), 0)).toBe(mask);
  }
  const order = Array.from({ length: 32 }, (_, i) => i);
  const full: number[][] = order.map((i) =>
    Array.from({ length: 9 }, (_, j) => (i < 16 === j < 8 ? 116 : 1)),
  );
  expect(commonCosts(full, order, 9).filter(Boolean)).toHaveLength(32);
  full[0][7] = 115;
  expect(commonCosts(full, order, 9).filter(Boolean)).toHaveLength(30);
  expect(() => commonCosts([full[0].slice(0, 8)], [0], 9)).toThrow(
    "INVALID_NINE_WAY_COSTS",
  );
  expect(() => commonCosts([Array(9).fill(117)], [0], 9)).toThrow();
});
test("reject invalid panels, incomplete histories and incomplete cost blocks", async () => {
  await expect(collect("missing" as Panel)).rejects.toThrow();
  expect(() => simulate("standard", panels.standard.first + 1, 4)).toThrow();
  expect(() => simulate("annual", panels.annual.first, 2049)).toThrow();
  expect(() => summarize("busy", [])).toThrow();
});
test("recompute a complete block, match the funded decisions and independently check all eight controls", () => {
  const d = panels.standard,
    p = read("standard");
  const teams = simulate("standard", d.first, 128);
  const cfg = configuration(),
    prior = loadPrior(),
    paired = loadPaired(),
    selective = loadPrevious(),
    team = streamTeam(d.first, d, cfg.setup);
  for (const pace of [true, false])
    for (const ref of references) {
      const existing = policy(
        team,
        d,
        ref,
        pace,
        cfg,
        prior,
        paired,
        selective,
      );
      const row = (pace ? teams[0].paced : teams[0].raw).find(
        (r) => r.arm === ref,
      );
      assert(row);
      expect(row.counts).toMatchObject(existing.counts);
      expect(row.changes).toEqual(existing.changes);
    }
  const rows = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || nine.some((a) => r.arm === a),
    ),
  }));
  const overall = exactWork<Counts>(rows, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  const sample = traceSummary(matchedTrace(teams));
  expect(sample.all.n).toBe(overall.results.at(-1)?.counts.proposed);
  expect(overall.blocks[0]).toEqual(p.outreach.blocks[0]);
  const same = identicalTeams<Counts>(teams, primary, references);
  assert(p.sameNine.feasible);
  expect(p.sameNine.blocks[0]).toMatchObject({
    treated: same.treated,
    minutes: same.minutes,
  });
  expect(() => matchedTrace(teams.slice(1))).toThrow();
  const r = teams[0].paced.at(-1);
  assert(r);
  expect(() =>
    audit(
      { ...r, counts: { ...r.counts, swaps: r.counts.proposed + 1 } },
      teams[0].raw[0].counts,
      true,
    ),
  ).toThrow();
}, 360000);
test("each published panel reconciles actual spend, deadlines, head-to-head outcomes and counterfactual evidence", () => {
  const m = loadModel();
  for (const k of Object.keys(panels) as Panel[]) {
    const p = read(k),
      base = p.prospective.results[0].counts;
    expect(p).toMatchObject({
      ...panels[k],
      panel: k,
      synthetic: true,
      primary,
      teamSize: 4,
      orders: 32,
      followUp: 8,
      teamsPerBlock: 32,
    });
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    for (const r of p.prospective.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
    for (const key of [
      "outreach",
      "variants",
      "unpaced",
      "combined",
    ] as const) {
      const v = p[key];
      expect(v.results.map((r) => r.arm)).toEqual(
        key === "variants" ? arms.slice(1) : nine,
      );
      expect(v.minutes).toBe(sum(v.blocks.map((b) => b.ordinary + b.target)));
      for (const r of v.results) {
        expect(
          minutes(r.counts, key === "combined" ? "combined" : "outreach"),
        ).toBe(v.minutes);
        audit(
          { arm: r.arm as (typeof arms)[number], counts: r.counts },
          base,
          key !== "unpaced",
        );
      }
      for (const t of v.sameTeams) {
        if (!t.feasible) continue;
        const kind = key === "combined" ? "combined" : "outreach";
        expect(minutes(t.proposed, kind)).toBe(t.minutes);
        expect(minutes(t.prior, kind)).toBe(t.minutes);
        expect(t.success).toBe(passes(t.proposed, t.prior));
      }
    }
    const s = p.sameNine;
    if (s.feasible) {
      expect(s.results.map((r) => r.arm)).toEqual(nine);
      expect(sum(s.blocks.map((b) => b.treated))).toBe(s.treated);
      expect(sum(s.blocks.map((b) => b.minutes))).toBe(s.minutes);
      for (const row of s.results) {
        expect(row.teamsWithWork).toBe(s.treated);
        expect(row.counts.minutes).toBe(s.minutes);
      }
    } else expect(s.minutes + s.treated).toBe(0);
    const tr = p.trace,
      c = p.outreach.results.at(-1)?.counts;
    assert(c);
    for (const key of [
      "n",
      "nowGain",
      "nowLoss",
      "offerGain",
      "offerLoss",
      "meetingGain",
      "meetingLoss",
      "nextGain",
      "nextLoss",
      "favorable",
    ] as const) {
      expect(tr.initial[key] + tr.after[key]).toBe(tr.all[key]);
      for (const rows of [tr.byCondition, tr.decisions])
        expect(sum(Object.values(rows).map((v) => v[key]))).toBe(tr.all[key]);
    }
    expect(tr.all.n).toBe(c.proposed);
    expect(tr.after.n).toBe(c.postVeto);
    expect(tr.decisions.accept.n).toBe(c.swaps);
    expect(tr.decisions.accept.offerGain).toBe(c.newOfferGained);
    expect(tr.decisions.accept.meetingLoss).toBe(c.newMetLost);
    if (
      Object.values(m.support).every(
        (e) => e.teams < 30 || e.upper > 0.1 || e.lower <= 0.5,
      )
    ) {
      const a = p.variants.sameTeams[0];
      assert(a.feasible);
      expect(a.treated * p.teamSize).toBe(p.pools);
      expect(a.proposed).toEqual(a.prior);
      expect(c.swaps).toBe(0);
    }
    for (const v of [
      p.outreach,
      p.combined,
      p.unpaced,
      p.variants,
      p.prospective,
      ...(s.feasible ? [s] : []),
    ]) {
      const a = v.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const t of v.comparisons) {
        const b = v.results.find((r) => r.arm === t.reference)?.counts;
        assert(b);
        for (const [name, field] of Object.entries({
          ...criteria.extra,
          repeated: "repeated",
          recovered: "recovered",
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
        } as const))
          expect(t.switches[name].more - t.switches[name].less).toBe(
            a[field] - b[field],
          );
        if ("successes" in t)
          expect(t.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
        else expect(t.success).toBe(passes(a, b));
      }
    }
  }
});
