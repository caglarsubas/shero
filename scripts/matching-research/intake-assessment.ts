import assert from "node:assert/strict";
import { pairedError } from "./slot-assessment";
import { round } from "./immediate-scores";
import { sum } from "./simulate";
import {
  cells,
  counts,
  examples,
  exposure,
  group,
  profile,
  type Case,
} from "./intake-data";
import { design, predict, type Fit, type Model } from "./intake-model";
import {
  choose,
  menus,
  modes,
  rank,
  type Policy,
  type Sources,
} from "./intake-rule";
import type { Sample } from "./intake-sample";
import type { Contrast } from "./loss-sample";
import { label } from "./loss-fit";
import { summarizeLoss } from "./loss-assessment";

export function forecasts(rows: Case[], fit: Fit) {
  return rows.map((row) => {
    assert(row.weight === 1);
    return {
      ...row,
      current: { risk: row.p, actual: row.priorActual },
      pooled: predict(fit, row, false),
      conditional: predict(fit, row),
    };
  });
}
type Datum = ReturnType<typeof forecasts>[number];
const methods = ["current", "pooled", "conditional"] as const;
type Method = (typeof methods)[number];
export function score(rows: Datum[], h: "risk" | "actual") {
  if (!rows.length) return null;
  const truth = (r: Datum) => (h === "risk" ? r.y : r.actual);
  const err = (r: Datum, k: Method) => (truth(r) - r[k][h]) ** 2;
  const positiveTeams = new Set(rows.filter(truth).map((t) => t.team)).size;
  const vs = (k: Method) => {
    const r = pairedError(
      rows.map((t) => ({
        team: t.team,
        delta: err(t, "conditional") - err(t, k),
      })),
    );
    assert(r);
    if (positiveTeams < 10) r.interval = null;
    return r;
  };
  const read = (k: Method) => ({
    expected: round(sum(rows.map((r) => r[k][h]))),
    brier: round(sum(rows.map((r) => err(r, k))) / rows.length),
  });
  return {
    n: rows.length,
    teams: new Set(rows.map((t) => t.team)).size,
    positiveTeams,
    observed: sum(rows.map(truth)),
    current: read("current"),
    pooled: read("pooled"),
    conditional: read("conditional"),
    vsCurrent: vs("current"),
    vsPooled: vs("pooled"),
  };
}
export function limits(rows: Datum[], k: Method) {
  const cut = design.ceilings.future;
  const band = (xs: Datum[]) => ({
    n: xs.length,
    teams: new Set(xs.map((r) => r.team)).size,
    positiveTeams: new Set(xs.filter((t) => t.y).map((t) => t.team)).size,
    observed: sum(xs.map((t) => t.y)),
    single: sum(xs.map((t) => t.single)),
    expected: round(sum(xs.map((t) => t[k].risk))),
  });
  return {
    within: band(rows.filter((t) => t[k].risk <= cut)),
    near: band(
      rows.filter((t) => t[k].risk >= cut / 2 && t[k].risk <= 1.5 * cut),
    ),
    above: band(rows.filter((t) => t[k].risk > cut)),
  };
}
function performance(rows: Datum[]) {
  const cellsOf = (rs: Datum[]) => ({
    robust: score(rs, "risk"),
    original: score(rs, "actual"),
    involvingSingle: sum(rs.map((t) => t.single)),
    thresholds: Object.fromEntries(methods.map((k) => [k, limits(rs, k)])),
  });
  return {
    ...cellsOf(rows),
    byCondition: Object.fromEntries(
      cells.flatMap((cell) => {
        const x = rows.filter((t) => t.cell === cell);
        return x.length ? [[cell, cellsOf(x)]] : [];
      }),
    ),
  };
}
export function diagnostics(rows: Sample[], model: Model, refs: Sources) {
  const selected = new Map<Policy, Contrast[]>(modes.map((k) => [k, []]));
  const reasons = {
    current: {} as Record<string, number>,
    conditional: {} as Record<string, number>,
  };
  const decisions = rows.map((r) => ({
    r,
    s: r.slots.map((t) => menus(t.input, r, model.fit, refs)),
  }));
  for (const { r, s } of decisions) {
    for (const v of s)
      for (const k of ["current", "conditional"] as const)
        for (const t of v[k].tested)
          reasons[k][t.reason] = (reasons[k][t.reason] ?? 0) + 1;
    for (const k of modes) {
      const t = choose(k, s, r, model, refs.current);
      if (t) selected.get(k)?.push(label(r.slots[t.i], t.index, 0));
    }
  }
  function selection(data: typeof decisions, qualified: boolean) {
    const affected = new Set<number>(),
      changed = new Set<number>();
    const old: Contrast[] = [],
      next: Contrast[] = [],
      u: Contrast[] = [],
      v: Contrast[] = [];
    for (const { r, s } of data)
      for (const [i, menu] of s.entries()) {
        const t = r.slots[i];
        const n = counts(t.input);
        if ((qualified ? n.qualified : n.open) < 2) continue;
        affected.add(r.id);
        const a = rank(qualified ? "qualifiedCurrent" : "openCurrent", menu);
        const b = rank(
          qualified ? "qualifiedConditional" : "openConditional",
          menu,
        );
        assert(a && b);
        old.push(label(t, a.index, 0));
        next.push(label(t, b.index, 0));
        if (a.index === b.index) continue;
        changed.add(r.id);
        u.push(label(t, b.index, a.index));
        v.push(label(t, a.index, b.index));
      }
    return {
      teams: affected.size,
      changedTeams: changed.size,
      different: u.length,
      current: summarizeLoss(old),
      conditional: summarizeLoss(next),
      conditionalVersusCurrent: summarizeLoss(u),
      currentVersusConditional: summarizeLoss(v),
    };
  }
  return {
    reasons,
    firstByTeam: Object.fromEntries(
      [...selected].map(([k, x]) => [k, summarizeLoss(x)]),
    ),
    multipleOpen: selection(decisions, false),
    multipleQualified: selection(decisions, true),
    conditionalQualified: Object.fromEntries(
      cells.flatMap((k) => {
        const cell = decisions.filter(({ r }) => group(r) === k);
        return cell.length ? [[k, selection(cell, true)]] : [];
      }),
    ),
  };
}
export function assessment(
  stage: "validate" | "challenge",
  rows: Sample[],
  model: Model,
  refs: Sources,
) {
  const xs = forecasts(
    examples(stage, rows, refs.current.fit.future),
    model.fit,
  );
  const switches = xs.filter((x) => x.kind === "switch"),
    partners = xs.filter((x) => x.kind === "partners");
  return {
    againstOriginal: performance(switches),
    qualified: performance(switches.filter((t) => t.qualified)),
    partners: performance(partners),
    qualifiedPartners: performance(partners.filter((t) => t.qualified)),
    decisions: diagnostics(rows, model, refs),
  };
}
// A compact, auditable list for the rare slots only. No real identifiers.
export function rare(rows: Sample[], m: Model, refs: Sources) {
  return rows.flatMap((r) =>
    r.slots.flatMap((t) => {
      const open = t.input.options.filter((o) => o.qualified);
      if (open.length < 2) return [];
      const s = menus(t.input, r, m.fit, refs);
      const directions = open.flatMap((a) =>
        open
          .filter((b) => a.index !== b.index)
          .map((b) => {
            const p = s.current.pair(a.index, b.index).future.left;
            const c = profile(r, t.input, a.index, b.index, p);
            return {
              a: a.index,
              b: b.index,
              current: round(p),
              conditional: round(predict(m.fit, c).risk),
              ...exposure(t, a.index, b.index),
            };
          }),
      );
      return [
        {
          team: r.id,
          cell: group(r),
          week: t.input.week,
          pool: t.input.pool,
          qualified: open.length,
          current: rank("qualifiedCurrent", s)?.index,
          conditional: rank("qualifiedConditional", s)?.index,
          directions,
        },
      ];
    }),
  );
}
