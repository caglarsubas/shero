import assert from "node:assert/strict";
import {
  pool,
  sensitivity,
} from "../scripts/matching-research/benchmark-slot-orders";
import { archive, aggregate } from "../scripts/matching-research/slot-totals";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  audit,
  collect,
  summarize,
} from "../scripts/matching-research/benchmark-slot";
import type { report } from "../scripts/matching-research/benchmark-slot-fit";
import { minutes } from "../scripts/matching-research/continuous-workload";
import type { Panel } from "../scripts/matching-research/screened-panels";
import { draws, sum } from "../scripts/matching-research/simulate";
import {
  file,
  loadModel,
  modes,
} from "../scripts/matching-research/slot-model";
import {
  active,
  combine,
  diagnostics,
  simulate,
} from "../scripts/matching-research/slot-panels";
import {
  panels,
  range,
  references,
} from "../scripts/matching-research/slot-references";
import {
  fixed,
  mask,
  compare,
  timing,
} from "../scripts/matching-research/slot-work";

const read = (panel: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/slot-${panel}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );

test("13 and 8 identical-funding policies match exhaustive subset search with arbitrary tie orders", () => {
  const rnd = draws("slot/teams", 31);
  for (const size of [8, 13]) {
    for (let trial = 0; trial < 60; trial++) {
      const n = 3 + rnd(7),
        order = Array.from({ length: n }, (_, i) => (i + trial) % n);
      const rows = order.map(() =>
        Array.from({ length: size }, () => rnd(5) + 1),
      );
      rows[1] = rows[0].map((x) => 7 - x);
      if (trial % 3 === 0) rows[2] = rows[1].slice();
      let count = 0,
        bits = 0;
      for (let b = 1; b < 2 ** n; b++) {
        const selected = order
          .filter((_, j) => b & (1 << (n - 1 - j)))
          .map((i) => rows[i]);
        if (selected.length < count) continue;
        if (
          new Set(rows[0].map((_, j) => sum(selected.map((x) => x[j]))))
            .size !== 1
        )
          continue;
        count = selected.length;
        bits = b;
      }
      const on = mask(rows, order);
      expect(on.filter(Boolean)).toHaveLength(count);
      expect(order.reduce((acc, i) => 2 * acc + Number(on[i]), 0)).toBe(bits);
    }
  }
});
test("all twelve signed differences matter, including at full capacity", () => {
  const order = Array.from({ length: 32 }, (_, i) => i);
  const rows: number[][] = order.map((i) =>
    Array.from({ length: 13 }, (_, j) => (i < 16 === j < 12 ? 116 : 1)),
  );
  expect(mask(rows, order).filter(Boolean)).toHaveLength(32);
  rows[0][11] = 115;
  expect(mask(rows, order).filter(Boolean)).toHaveLength(30);
  expect(
    mask(
      [
        [8, 5],
        [4, 7],
        [7, 4],
      ],
      [0, 1, 2],
    ),
  ).toEqual([true, true, false]);
  expect(mask([[8, 5]], [0])).toEqual([false]);
  expect(() => mask([[1, -2]], [0])).toThrow();
  expect(() => mask([[2, 3, 4]], [0])).toThrow();
  expect(() => mask([Array(13).fill(117)], [0])).toThrow();
});
test("panels require complete blocks and exact team identities", async () => {
  await expect(collect("missing" as Panel)).rejects.toThrow();
  expect(() => range("standard", panels.standard.first + 2, 4)).toThrow();
  expect(() => range("busy", panels.busy.first, 1028)).toThrow();
  expect(() => range("standard", panels.standard.first, 0)).toThrow();
  expect(() => fixed([], active)).toThrow();
});
test("independent simulations reproduce first dates, funding masks, single-slot paths and outcomes", () => {
  const panel = "standard",
    d = panels[panel];
  const m = loadModel();
  const base = references(panel, d.first, 128),
    replays = simulate(panel, d.first, 128);
  const rows = base.map((b, i) => combine(b, replays[i], m));
  for (const r of rows) audit(r, d.activeWeeks);
  const orders = sensitivity(rows, 3);
  expect(orders.orders[0].replaced).toBe(0);
  expect(orders.orders[0].minutes).toBe(
    compare(rows, d.activeWeeks, active, fixed(rows, active)).minutes,
  );
  expect(orders.orders.every((t) => t.replaced <= orders.teams)).toBe(true);
  const p = read(panel);
  for (const [arms, group] of [
    [active, p.shared],
    [diagnostics, p.controls],
  ] as const) {
    const on = fixed(rows, arms);
    expect(rows.filter((_, i) => on[i]).map((r) => r.id)).toEqual(
      group.fundedIds.filter((i) => i < d.first + 128),
    );
    const summary = compare(rows, d.activeWeeks, arms, on);
    for (const r of summary.results)
      expect(r.counts.minutes).toBe(summary.minutes);
    const back = timing(rows, on, d.activeWeeks, "screened", "individual");
    expect(back.all.missed + back.all.delayed).toBe(0);
  }
  expect(() => fixed(rows.slice(1), active)).toThrow();
  expect(() => fixed(rows, ["individual", "individual"])).toThrow();
  expect(() => fixed(rows, active, "combined")).toThrow();
  expect(() => summarize(panel, base, replays, m)).toThrow();
  expect(() => combine(base[0], replays[1], m)).toThrow();
  const changed = structuredClone(replays[0]);
  changed.original.counts.minutes++;
  expect(() => combine(base[0], changed, m)).toThrow();
  const bad = structuredClone(rows[0]);
  bad.runs[0].first.pop();
  expect(() => audit(bad, d.activeWeeks)).toThrow();
}, 360000);
test("six disjoint archived panels cover twelve baselines under both workload definitions", () => {
  let pools = 0;
  const ids = new Set<number>();
  for (const panel of Object.keys(panels) as Panel[]) {
    const p = read(panel);
    const d = panels[panel];
    expect(p.first).toBe(d.first);
    expect(p.pools).toBe(d.pools);
    for (let i = d.first; i < d.first + d.pools; i++) ids.add(i);
    pools += p.pools;
    expect(p.shared.results.map((r) => r.arm)).toEqual(active);
    expect(p.controls.results.map((r) => r.arm)).toEqual(diagnostics);
    expect(p.prospective.teams * 4).toBe(p.pools);
    expect(p.prospective.minutes).toBeNull();
    for (const pairs of [p.pairs, p.combined]) {
      expect(pairs.map((q) => q.results[0].arm)).toEqual(active.slice(0, -1));
      for (const q of pairs)
        expect(q.teams).toBeGreaterThanOrEqual(
          q.basis === "outreach" ? p.shared.teams : 0,
        );
    }
    for (const q of [p.shared, ...p.pairs, ...p.combined, p.controls]) {
      assert(q.basis !== "prospective");
      expect(q.teams).toBe(q.fundedIds.length);
      expect(q.feasible).toBe(q.teams > 0);
      expect(new Set(q.fundedIds).size).toBe(q.teams);
      expect(
        q.fundedIds.every(
          (i) => i >= d.first && i < d.first + d.pools && i % 4 === 0,
        ),
      ).toBe(true);
      for (const row of q.results)
        expect(minutes(row.counts, q.basis)).toBe(q.minutes);
      expect(q.comparisons).toHaveLength(q.results.length - 1);
      for (const [i, c] of q.comparisons.entries()) {
        expect(c.delta).toBe(
          q.results[q.results.length - 1].counts.repeated -
            q.results[i].counts.repeated,
        );
        expect(c.access.newOffers + c.access.advanced).toBe(c.access.all.gains);
        expect(
          c.access.follow.unresolved +
            c.access.follow.resolved +
            c.access.follow.incomplete,
        ).toBe(c.access.all.delayed + c.access.all.missed);
      }
    }
    for (const k of modes)
      expect(p.versusRetain[k].all.people).toBe(
        p.controls.results[0].funded.people +
          p.controls.results[0].funded.followUpMature,
      );
    expect(p.shared.results.at(-1)?.counts).toEqual(
      p.shared.results.at(-2)?.counts,
    );
    expect(p.versusRetain.individual.all).toMatchObject({
      gains: 0,
      missed: 0,
      delayed: 0,
    });
  }
  expect(ids.size).toBe(10240);
  expect(pools).toBe(ids.size);
});
test("calibration and evidence are frozen separately from the held-out evaluation", () => {
  const result: ReturnType<typeof report> = JSON.parse(
    readFileSync(file, "utf8"),
  );
  expect(loadModel()).toEqual(result.model);
  expect(result.authorized).toEqual([]);
  const { validate: v } = result.counts,
    a = result.validation;
  expect(a.all.n).toBe(v.alternatives);
  expect(a.qualified.n).toBe(v.pass);
  expect(a.multiPass.left.n).toBe(v.multiPass);
  expect(a.multiOpen.left.n).toBe(v.multiOpen);
  expect(a.people.all.robust?.n).toBe(v.ratings);
  expect(sum(a.people.bins.map((b) => b.robust?.n ?? 0))).toBe(v.ratings);
  expect(a.all.n).toBe(sum(Object.values(a.decisions)));
  expect(sum(Object.values(result.counts).map((v) => v.pools))).toBe(53760);
  expect(sum(Object.values(result.model.support).map((e) => e.teams))).toBe(
    result.evidence.firstPerTeam.points.teams,
  );
});

test("pooled results preserve common funding, identify impossible panels and suppress sparse intervals", () => {
  const s = archive();
  expect(s.shared).toMatchObject({ teams: 745, minutes: 50958 });
  expect(s.shared.results.every((t) => t.funded.minutes === 50958)).toBe(true);
  expect(s.shared.results.at(-1)?.funded).toMatchObject({
    repeated: 128,
    swaps: 0,
    recovered: 117,
  });
  expect(s.shared.comparisons[0].delta).toBe(-16);
  expect(s.shared.comparisons[1].delta).toBe(18);
  expect(s.shared.comparisons[4].interval).toBeNull();
  expect(s.pairs.at(-1)).toMatchObject({ teams: 2560, minutes: 179958 });
  expect(s.pairs.at(-1)?.comparisons[0].access.all).toMatchObject({
    people: 1086133,
    delayed: 0,
    missed: 0,
    gains: 0,
  });
  expect(s.controls).toMatchObject({ teams: 2472, minutes: 173699 });
  expect(s.versusRetain.risk.all).toMatchObject({
    missed: 1,
    delayed: 1,
    gains: 3,
  });
  expect(s.versusRetain.openRisk.all).toMatchObject({
    missed: 41,
    delayed: 15,
  });
  const standard = read("standard").shared;
  expect(() => aggregate([standard, standard], active)).toThrow();
  expect(read("annualPressure").shared.feasible).toBe(false);
});

test("32 funding priorities vary the same tied decisions without adding independent data", () => {
  const study: ReturnType<typeof pool> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/slot-orders.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  expect(pool(study.panels)).toEqual(study);
  expect(study.teams).toBe(745);
  expect(study.replaced).toEqual([0, 48]);
  expect(study.delta[1]).toEqual([14, 20]);
  expect(study.delta.at(-1)).toEqual([0, 0]);
  for (const t of study.panels) {
    const group = read(t.panel).shared;
    expect(t.teams).toBe(group.teams);
    expect(t.orders[0].repeats).toEqual(
      group.results.map((r) => r.funded.repeated),
    );
    expect(t.orders[0].minutes).toBe(group.minutes);
    if (t.panel === "annualPressure")
      expect(t.gap[1]).toEqual({ arm: "recalibrated", min: -72, max: -4 });
  }
  expect(() => pool(study.panels.slice(1))).toThrow();
});
