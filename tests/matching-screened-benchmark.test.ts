import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import {
  audit,
  collect,
  matchedTrace,
  timing,
  summarize,
  traceSummary,
} from "../scripts/matching-research/benchmark-screened";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import { loadModel as loadPrior } from "../scripts/matching-research/claimant-model";
import {
  arms,
  twelve,
  panels,
  primary,
  references,
  simulate,
  type Panel,
  type Counts,
} from "../scripts/matching-research/screened-panels";
import { run as jointGain } from "../scripts/matching-research/joint-gain-panels";
import { loadModel as previous } from "../scripts/matching-research/joint-gain-model";
import { loadModel } from "../scripts/matching-research/screened-model";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { loadModel as loadPaired } from "../scripts/matching-research/paired-model";
import { loadModel as loadPrevious } from "../scripts/matching-research/selective-model";
import { run as continuation } from "../scripts/matching-research/continuation-panels";
import { loadModel as priorModel } from "../scripts/matching-research/continuation-model";
import { policy } from "../scripts/matching-research/selective-panels";
import { draws, sum } from "../scripts/matching-research/simulate";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";

import { run as fourWay } from "../scripts/matching-research/immediate-panels";
import { loadModel as oldModel } from "../scripts/matching-research/immediate-model";
import { variable } from "../scripts/matching-research/screened-sample";
const read = (k: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/screened-${k}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("twelve equal workloads and deterministic priorities agree with exhaustive enumeration", () => {
  const rnd = draws("screened/exhaustive", 30);
  for (let trial = 0; trial < 90; trial++) {
    const n = 2 + rnd(9),
      order = Array.from({ length: n }, (_, i) => (i + trial) % n);
    const rows = order.map(() =>
      Array.from({ length: 12 }, () => rnd(5) + Number(trial % 3 !== 0)),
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
    const s = commonCosts(rows, order, 12);
    expect(s.filter(Boolean)).toHaveLength(best);
    expect(order.reduce((n, i) => n * 2 + Number(s[i]), 0)).toBe(mask);
  }
  const order = Array.from({ length: 32 }, (_, i) => i);
  const full: number[][] = order.map((i) =>
    Array.from({ length: 12 }, (_, j) => (i < 16 === j < 11 ? 116 : 1)),
  );
  expect(commonCosts(full, order, 12).filter(Boolean)).toHaveLength(32);
  full[0][10] = 115;
  expect(commonCosts(full, order, 12).filter(Boolean)).toHaveLength(30);
  expect(() => commonCosts([full[0].slice(0, 11)], [0], 12)).toThrow(
    "INVALID_TWELVE_WAY_COSTS",
  );
  expect(() => commonCosts([Array(12).fill(117)], [0], 12)).toThrow();
});
test("reject invalid panels, incomplete histories and incomplete cost blocks", async () => {
  await expect(collect("missing" as Panel)).rejects.toThrow();
  expect(() => simulate("standard", panels.standard.first + 1, 4)).toThrow();
  expect(() => simulate("annual", panels.annual.first, 2049)).toThrow();
  expect(() => summarize("busy", [])).toThrow();
});
test("recompute a complete block, match the funded decisions and independently check all eleven controls", () => {
  const d = panels.standard,
    p = read("standard");
  const teams = simulate("standard", d.first, 128);
  const cfg = configuration(),
    prior = loadPrior(),
    paired = loadPaired(),
    selective = loadPrevious(),
    team = streamTeam(d.first, d, cfg.setup, { variable: variable(d.first) });
  for (const pace of [true, false])
    for (const ref of references) {
      const existing =
        ref === "fourWay"
          ? fourWay(team, d, pace, ref, oldModel(), { prior, config: cfg })
              .result
          : ref === "jointGain"
            ? jointGain(team, d, pace, ref, previous(), { prior, config: cfg })
                .result
            : ref === "continuation"
              ? continuation(team, d, ref, pace, cfg, prior, priorModel())
                  .result
              : policy(team, d, ref, pace, cfg, prior, paired, selective);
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
      (r) => r.arm === "firstDispatch" || twelve.some((a) => r.arm === a),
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
  assert(p.sameTwelve.feasible);
  expect(p.sameTwelve.blocks[0]).toMatchObject({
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
        key === "variants" ? arms.slice(1) : twelve,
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
    const s = p.sameTwelve;
    if (s.feasible) {
      expect(s.results.map((r) => r.arm)).toEqual(twelve);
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
      "open",
      "immediateGains",
      "immediate",
      "jointGains",
      "delays",
      "adverse",
      "improved",
      "unverified",
      "delayedGains",
      "offerGains",
      "offerLosses",
      "metGains",
      "metLosses",
      "fourGains",
      "fourLosses",
    ] as const) {
      expect(tr.initial[key] + tr.after[key]).toBe(tr.all[key]);
      for (const rows of [tr.byCondition, tr.decisions])
        expect(sum(Object.values(rows).map((v) => v[key]))).toBe(tr.all[key]);
    }
    const sel = tr.selected;
    expect(sel.n).toBeLessThanOrEqual(c.proposed);
    expect(tr.approved.n).toBe(c.swaps);
    expect(sel.observed.futureSingle).toBeLessThanOrEqual(sel.observed.future);
    expect(sel.observed.future).toBeLessThanOrEqual(sel.observed.first);
    expect(
      sel.impact.all.delayed + sel.impact.all.missed,
    ).toBeGreaterThanOrEqual(sel.observed.first);
    expect(p.firstOffers.policy.minutes).toBe(p.outreach.minutes);
    expect(p.firstOffers.diagnostic.minutes).toBe(p.variants.minutes);
    for (const { access, follow } of Object.values(p.firstOffers)) {
      expect(follow.resolved + follow.incomplete + follow.unresolved).toBe(
        access.all.delayed + access.all.missed,
      );
      expect(access.all.recovered).toBe(follow.resolved);
    }
    expect(tr.all.n).toBe(c.proposed);
    expect(tr.all.improved).toBe(
      tr.all.jointGains + tr.all.unverified + tr.all.delayedGains,
    );
    expect(tr.qualified.n).toBe(c.qualified);
    expect(tr.decisions.accept.jointGains).toBe(c.jointGains);
    expect(tr.decisions.accept.adverse).toBe(c.adverse);
    for (const [group, t] of Object.entries(tr.byCondition)) {
      expect(
        group.startsWith(`${k === "replication" ? "standard" : k}/paced/`),
      ).toBe(true);
      expect(m.support[group]).toBeDefined();
      expect(t.jointGains + t.adverse).toBeLessThanOrEqual(t.n);
    }
    expect(tr.after.n).toBe(c.postVeto);
    expect(tr.decisions.accept.n).toBe(c.swaps);
    expect(tr.decisions.accept.offerGains).toBe(c.newOfferGained);
    expect(tr.decisions.accept.metLosses).toBe(c.newMetLost);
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
test("equal minutes can move funding and expose a missed first offer before recovery follow-up ends", () => {
  const rows: Parameters<typeof timing>[0] = Array.from(
    { length: 32 },
    (_, i) => ({
      first: 1300000 + 4 * i,
      paced: twelve.map((arm) => ({
        arm,
        counts: {
          minutes: Number(
            !(arm === "fourWay" && i === 0) && !(arm === primary && i === 1),
          ),
        },
      })),
      times:
        i === 0
          ? [[30, true, 33, -1, -1, -1]]
          : i === 1
            ? [[30, true, 33, 30, 30, 30]]
            : i === 2
              ? [[31, true, 31, 31, 31, 31]]
              : [],
    }),
  );
  const t = timing(rows, 26);
  expect(t).toMatchObject({
    minutes: 31,
    changedFunding: 2,
    censored: 1,
    lossTeams: 2,
    follow: { resolved: 1, incomplete: 1, unresolved: 0 },
  });
  expect(t.access.both).toMatchObject({
    people: 2,
    missed: 1,
    delayed: 1,
    gains: 0,
    recovered: 1,
  });
});
