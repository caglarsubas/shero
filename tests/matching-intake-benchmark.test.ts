import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  combine,
  type report,
} from "../scripts/matching-research/benchmark-intake";
import type { report as fitReport } from "../scripts/matching-research/benchmark-intake-fit";
import { results } from "../scripts/matching-research/benchmark-intake-redraw";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { cells } from "../scripts/matching-research/intake-data";
import {
  loadModel,
  file,
  design,
} from "../scripts/matching-research/intake-model";
import {
  branches,
  panels,
  resolve,
  type Row,
} from "../scripts/matching-research/intake-panels";
import { modes, sources } from "../scripts/matching-research/intake-rule";
import { size, stages } from "../scripts/matching-research/intake-sample";
import {
  aggregate,
  comparisons,
  compare,
  funding,
} from "../scripts/matching-research/intake-work";
import {
  measures,
  type Counts,
} from "../scripts/matching-research/slot-references";
import { sum } from "../scripts/matching-research/simulate";

function archive(): ReturnType<typeof report> {
  return JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/intake-work.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
function model(): ReturnType<typeof fitReport> {
  return JSON.parse(readFileSync(file, "utf8"));
}
function synthetic(id: number): Row {
  const counts = (n: number) =>
    Object.fromEntries(
      measures.map((k) => [k, k === "minutes" ? n : k === "people" ? 2 : 0]),
    ) as Counts;
  const original = { counts: counts(5), first: [1, 4] };
  return {
    id,
    people: [
      [0, 0],
      [3, 1],
    ],
    cell: "standard/steady",
    weeks: [1],
    ordinary: { counts: counts(0), first: [1, 4] },
    outcomes: Object.fromEntries(
      modes.map((k) => [k, structuredClone(original)]),
    ) as Row["outcomes"],
    picks: Object.fromEntries(modes.map((k) => [k, null])) as Row["picks"],
    trace: {
      slots: 1,
      multipleOpen: 0,
      qualified: 0,
      multipleQualified: 0,
      priorPass: 0,
      pass: 0,
      member: 0,
      future: 0,
    },
  };
}
test("both policies must fund the identical teams in each block even when global costs cancel", () => {
  const rows = Array.from({ length: 64 }, (_, i) => synthetic(i * 4));
  for (const [i, r] of rows.entries())
    r.outcomes.conditional.counts.minutes = i < 32 ? 4 : 6;
  expect(funding(rows, "guarded", "outreach").filter(Boolean)).toHaveLength(0);
  rows[0].outcomes.conditional.counts.minutes = 6;
  rows[32].outcomes.conditional.counts.minutes = 4;
  const on = funding(rows, "guarded", "outreach");
  expect(on.filter(Boolean)).toHaveLength(4);
  expect(on[0] && on[32]).toBe(true);
  expect(() => funding(rows.slice(1), "guarded", "outreach")).toThrow();
  expect(() =>
    funding(
      rows.map(() => rows[0]),
      "guarded",
      "combined",
    ),
  ).toThrow();
});
test("an earlier offer for a waiting person never erases a future single-window loss", () => {
  const rows = Array.from({ length: 32 }, (_, i) => synthetic(i * 4));
  const first = rows[0];
  first.picks.conditional = { i: 0, index: 1 };
  first.outcomes.conditional.first = [1, 7];
  first.outcomes.current.first = [2, 4];
  first.outcomes.conditional.counts.swaps = 1;
  const x = compare(rows, 26, "guarded");
  expect(x.changed).toBe(1);
  expect(x.loss).toEqual({
    existing: 0,
    existingSingle: 0,
    future: 1,
    futureSingle: 1,
  });
  expect(x.gain).toEqual({
    existing: 1,
    existingSingle: 0,
    future: 0,
    futureSingle: 0,
  });
  expect(x.access.all.missed).toBe(1);
  expect(x.access.advanced).toBe(1);
  expect(() => aggregate([x, x])).toThrow();
});
test("fresh block reproduces the funded menus, original selection and deployment mask", () => {
  const p = archive().results[0],
    m = loadModel(),
    refs = sources();
  const first = panels.standard.first,
    raw = branches("standard", first, 128);
  const rows = raw.map((b) => resolve("standard", b, m, refs));
  expect(rows.some((r) => r.trace.multipleOpen)).toBe(true);
  for (const g of [...p.outcomes, p.combined]) {
    const fresh = compare(rows, 26, g.pair, g.basis);
    expect(fresh.fundedIds).toEqual(g.fundedIds.filter((i) => i < first + 128));
  }
  const r = raw.find((t) => t.id === 2000016);
  if (!r) throw Error("MISSING_BENCHMARK_TEAM");
  const reference = resolve("standard", r, m, refs);
  for (const s of r.slots) {
    for (const c of s.choices) c.run.counts.repeated += 7;
  }
  expect(resolve("standard", r, m, refs).picks).toEqual(reference.picks);
  expect(() => resolve("busy", r, m, refs)).toThrow();
}, 240000);
test("all panels reconcile decisions, access changes, both definitions of workload and seeded ties", () => {
  const r = archive();
  expect(combine(r.results)).toEqual(r.totals);
  expect(r.comparisons).toEqual(comparisons);
  expect(new Set(r.totals.conditions.map((t) => t.cell))).toEqual(
    new Set(cells),
  );
  for (const p of r.results) {
    expect(p.first).toBe(panels[p.panel].first);
    expect(p.orders).toHaveLength(32);
    for (const g of [...p.outcomes, p.combined]) {
      const a = g.access;
      expect(g.teams).toBe(new Set(g.fundedIds).size);
      expect(
        g.fundedIds.every(
          (id) => id >= p.first && id < p.first + p.pools && id % 4 === 0,
        ),
      ).toBe(true);
      expect(g.minutes).toBe(minutes(g.old, g.basis) + g.ordinary);
      expect(g.minutes).toBe(minutes(g.next, g.basis) + g.ordinary);
      expect(g.delta).toBe(g.next.repeated - g.old.repeated);
      expect(a.all.missed + a.all.delayed).toBe(
        a.follow.resolved + a.follow.unresolved + a.follow.incomplete,
      );
      expect(a.all.people + a.censored).toBe(
        g.old.people + g.old.followUpPeople,
      );
      if (!g.differentSlots)
        expect(a.all.missed + a.all.delayed).toBe(
          g.loss.existing + g.loss.future,
        );
      expect(g.loss.futureSingle).toBeLessThanOrEqual(g.loss.future);
      expect(g.loss.existingSingle).toBeLessThanOrEqual(g.loss.existing);
    }
    expect(sum(p.conditions.map((c) => c.teams))).toBe(p.outcomes[0].teams);
  }
  expect(r.totals.outcomes[0].teams).toBeLessThanOrEqual(2560);
  expect(r.totals.combined.basis).toBe("combined");
});
test("every rare case and observed threshold has a reproducible denominator", () => {
  const p = model();
  expect(p.model).toEqual(loadModel());
  expect(p.design).toEqual(design);
  for (const k of Object.keys(stages) as Array<keyof typeof stages>) {
    const totals = p.counts[k];
    expect(totals.pools).toBe(size(k));
    for (const v of Object.keys(totals) as Array<keyof typeof totals>)
      expect(sum(p.conditions[k].map((c) => c[v]))).toBe(totals[v]);
  }
  expect(p.counts.validate.open).toBe(p.counts.validate.sampled);
  expect(p.counts.challenge.multiQualified).toBe(p.counts.challenge.sampled);
  expect(p.counts.calibrate.multiQualified).toBeGreaterThan(0);
  for (const [k, r, c] of [
    ["validation", p.validation, p.counts.validate],
    ["challenge", p.challenge, p.counts.challenge],
  ] as const) {
    expect(p.rare[k].length).toBe(c.multiQualified);
    expect(sum(p.rare[k].map((x) => x.directions.length))).toBe(
      r.qualifiedPartners.robust?.n ?? 0,
    );
    expect(r.qualified.robust?.n ?? 0).toBe(
      k === "validation"
        ? c.qualifiedPartners
        : sum(p.rare[k].map((t) => t.qualified)),
    );
    for (const t of [
      r.qualified,
      r.partners,
      r.againstOriginal,
      r.qualifiedPartners,
    ]) {
      const total = t.robust;
      expect(
        sum(Object.values(t.byCondition).map((x) => x.robust?.n ?? 0)),
      ).toBe(total?.n ?? 0);
      if (!total) continue;
      for (const key of ["current", "pooled", "conditional"] as const) {
        const { within, above } = t.thresholds[key];
        expect(within.n + above.n).toBe(total.n);
        expect(within.observed + above.observed).toBe(total.observed);
        expect(within.expected + above.expected).toBeCloseTo(
          total[key].expected,
          5,
        );
        expect(t.original?.[key].expected ?? 0).toBeLessThanOrEqual(
          total[key].expected,
        );
      }
      if (total.positiveTeams < 10) expect(total.vsCurrent.interval).toBeNull();
    }
  }
});
test("additional volume draws never increase independent sample size or approval evidence", () => {
  const p = model(),
    r: ReturnType<typeof results> = JSON.parse(
      readFileSync(
        new URL(
          "../resources/docs/matching-research/intake-redraw.json",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  expect(results(p.rare.challenge, r.rows)).toEqual(r);
  expect(r.rows.length).toBeGreaterThan(1);
  expect(r.partners?.teams).toBe(p.counts.challenge.multiTeams);
  expect(r.partners?.draws).toBe(
    r.repetitions * (p.challenge.qualifiedPartners.robust?.n ?? 0),
  );
  expect(r.partners?.original).toBe(
    p.challenge.qualifiedPartners.original?.observed,
  );
  expect(() => results(p.rare.challenge, r.rows.slice(1))).toThrow();
});
