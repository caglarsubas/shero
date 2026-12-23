import { accuracy, pairedError } from "./slot-assessment";
import { forecast, type Fit as Prior } from "./slot-model";
import { sum } from "./simulate";
import type { Scope } from "./loss-features";
import { event, label, unordered } from "./loss-fit";
import { design, type Law, type Model } from "./loss-model";
import { choose, menu, modes, type Menu, type Mode } from "./loss-rule";
import type { Observed, Contrast, Sample } from "./loss-sample";
import { round } from "./immediate-scores";

type Case = { team: number; s: Observed; m: Menu };
type Read = {
  team: number;
  p: number;
  y: number;
  base: number;
  observed: number;
  target: number;
  proxy: number | null;
};
// Check calibration near the operational ceilings separately. Passing a
// single probability ceiling does not authorize a change to a funded slot.
export function bandsAt(
  rows: Pick<Read, "team" | "p" | "y">[],
  ceiling: number,
) {
  const band = (subset: typeof rows) => ({
    n: subset.length,
    teams: new Set(subset.map((r) => r.team)).size,
    positiveTeams: new Set(subset.filter((r) => r.y).map((r) => r.team)).size,
    observed: sum(subset.map((r) => r.y)),
    expected: round(sum(subset.map((r) => r.p))),
  });
  return {
    ceiling,
    within: band(rows.filter((r) => r.p <= ceiling)),
    above: band(rows.filter((r) => r.p > ceiling)),
  };
}
function performance(rows: Read[], ceiling: number) {
  const proxy = rows.filter((t) => t.proxy !== null);
  const brier = (p: number, y: number) => (p - y) ** 2;
  const error = pairedError(
    proxy.map(({ team, y, p, proxy }) => ({
      team,
      delta: brier(p, y) - brier(proxy ?? 0, y),
    })),
  );
  if (error && new Set(proxy.filter((r) => r.y).map((r) => r.team)).size < 10)
    error.interval = null;
  return {
    robust: accuracy(rows),
    bands: bandsAt(rows, ceiling),
    original: rows.length
      ? {
          n: rows.length,
          predicted: round(sum(rows.map((t) => t.observed))),
          observed: sum(rows.map((t) => t.target)),
          brier: round(
            sum(rows.map((t) => brier(t.observed, t.target))) / rows.length,
          ),
        }
      : null,
    proxy: proxy.length
      ? {
          n: proxy.length,
          brier: round(
            sum(proxy.map((t) => brier(t.proxy ?? 0, t.y))) / proxy.length,
          ),
          difference: error,
        }
      : null,
  };
}
type Band = "retain" | "between" | "open" | "qualified" | "bothQualified";
function scores(cases: Case[], model: Model, prior: Prior) {
  const bands = [
    "retain",
    "between",
    "open",
    "qualified",
    "bothQualified",
  ] as const;
  const results = Object.fromEntries(
    bands.map((k) => [
      k,
      {
        person: [] as Read[],
        existing: [] as Read[],
        future: [] as Read[],
        single: [] as Read[],
        local: [] as Read[],
        otherPool: [] as Read[],
      },
    ]),
  ) as Record<Band, Record<Scope | "single" | "local" | "otherPool", Read[]>>;
  for (const { team, s, m } of cases) {
    const { input } = s;
    const forecasts = new Map(
      input.options.map((t) => [t.index, forecast(prior, t)]),
    );
    function proxy(index: number, k: Scope, i: number) {
      if (k === "existing") return null;
      if (k === "person" && input.people[i].pool !== input.pool) return null;
      if (!index) return 0;
      const p = forecasts.get(index);
      if (k === "future") return p?.future ?? null;
      return p?.people.find((t) => t.id === input.people[i].id)?.robust ?? null;
    }
    for (const { left, right } of unordered(s)) {
      const law = m.pair(left.a, left.b);
      const add = (k: Scope, p: Law, i = -1) => {
        for (const [r, prob, observed] of [
          [left, p.left, p.observedLeft],
          [right, p.right, p.observedRight],
        ] as const) {
          if (!r.a) continue; // Retain comparisons measure the proposed switch.
          const a = proxy(r.a, k, i),
            b = proxy(r.b, k, i);
          const t = model.fit[k].train;
          const item = {
            team,
            p: prob,
            observed,
            target: +event(k, r.actual, i),
            y: +event(k, r, i),
            base: (t.any + t.both) / (2 * t.n),
            proxy: a === null || b === null ? null : a * (1 - b),
          };
          function record(band: Band) {
            const g = results[band];
            g[k].push(item);
            if (k === "person") {
              const who = input.people[i];
              if (who.single) g.single.push(item);
              g[who.pool === input.pool ? "local" : "otherPool"].push(item);
            }
          }
          const l = input.options.find((t) => t.index === r.a),
            other = input.options.find((t) => t.index === r.b);
          if (!r.b) {
            record("retain");
            if (l?.qualified) record("qualified");
          } else {
            record("between");
            if (l?.open && other?.open) record("open");
            if (l?.qualified && other?.qualified) record("bothQualified");
          }
        }
      };
      add("existing", law.existing);
      add("future", law.future);
      law.people.forEach((p, i) => {
        add("person", p, i);
      });
    }
  }
  return Object.fromEntries(
    bands.map((b) => [
      b,
      Object.fromEntries(
        Object.entries(results[b]).map(([k, xs]) => [
          k,
          performance(
            xs,
            k === "existing"
              ? design.ceilings.first
              : k === "future"
                ? design.ceilings.future
                : design.ceilings.member,
          ),
        ]),
      ),
    ]),
  );
}
export function summarizeLoss(rows: Contrast[]) {
  const count = (f: (r: Contrast) => boolean) => rows.filter(f).length;
  const actual = rows.map((r) => r.actual);
  const existing = count((r) => r.people.length > 0),
    future = count((r) => r.future),
    both = count((r) => r.people.length > 0 && r.future);
  return {
    n: rows.length,
    existing,
    future,
    both,
    any: existing + future - both,
    futureSingle: count((r) => r.futureSingle),
    people: sum(rows.map((r) => r.people.length)),
    original: {
      existing: actual.filter((r) => r.people.length > 0).length,
      future: actual.filter((r) => r.future).length,
      any: actual.filter((r) => r.future || r.people.length).length,
      delayed: sum(actual.map((r) => r.delayed)),
      missed: sum(actual.map((r) => r.missed)),
    },
  };
}
function alternatives(xs: Case[], left: Mode, right: Mode) {
  const a: Contrast[] = [],
    b: Contrast[] = [],
    one: Contrast[] = [],
    two: Contrast[] = [];
  const teams = new Set<number>(),
    changed = new Set<number>();
  for (const { team, s, m } of xs) {
    const l = m.recommend(left),
      r = m.recommend(right);
    if (!l || !r) continue;
    teams.add(team);
    a.push(label(s, l.index, 0));
    b.push(label(s, r.index, 0));
    if (l.index === r.index) continue;
    changed.add(team);
    one.push(label(s, l.index, r.index));
    two.push(label(s, r.index, l.index));
  }
  return {
    left,
    right,
    teams: teams.size,
    changedTeams: changed.size,
    different: one.length,
    leftVersusRetain: summarizeLoss(a),
    rightVersusRetain: summarizeLoss(b),
    leftVersusRight: summarizeLoss(one),
    rightVersusLeft: summarizeLoss(two),
  };
}
export function assess(model: Model, prior: Prior, rows: Sample[]) {
  const cases: Case[] = [];
  const vetoes: Record<string, number> = {};
  const selected: Record<string, Contrast[]> = {};
  for (const k of modes) selected[k] = [];
  let passes = 0,
    protectedGains = 0,
    extra = 0,
    addedLoss = 0;
  const qualified: Contrast[] = [];
  for (const r of rows) {
    const menus = r.slots.map((s) => menu(model.fit, prior, s.input));
    for (const [i, s] of r.slots.entries()) {
      const m = menus[i];
      cases.push({ team: r.id, s, m });
      for (const t of m.tested) {
        vetoes[t.reason] = (vetoes[t.reason] ?? 0) + 1;
        passes += +(t.reason === "pass");
        const y = s.outcomes.find((o) => o.index === t.index)?.y;
        protectedGains += y?.safeGain ?? 0;
        const f = label(s, t.index, 0);
        qualified.push(f);
        if (!s.input.options.find((o) => o.index === t.index)?.nominee) {
          extra++;
          addedLoss += +(f.future || f.people.length > 0);
        }
      }
    }
    for (const k of modes) {
      const t = choose(menus, model, k);
      if (t) selected[k].push(label(r.slots[t.i], t.index, 0));
    }
  }
  return {
    scores: scores(cases, model, prior),
    vetoes,
    passes,
    extra,
    addedLoss,
    protectedGains,
    qualified: summarizeLoss(qualified),
    firstByTeam: Object.fromEntries(
      modes.map((k) => [k, summarizeLoss(selected[k])]),
    ),
    againstGain: alternatives(cases, "openPaired", "openGain"),
    againstPeak: alternatives(cases, "openPaired", "openPeak"),
    againstExisting: alternatives(cases, "openPaired", "openExisting"),
  };
}
