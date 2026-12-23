import assert from "node:assert/strict";
import { round } from "./immediate-scores";
import { sum } from "./simulate";
import { proof, type Rated, type Case } from "./slot-fit";
import {
  approval,
  best,
  rank,
  modes,
  type Model,
  type Mode,
} from "./slot-model";
import { localFeatures, optionFeatures } from "./slot-replay";
import type { Sample } from "./slot-sample";

type Datum = { team: number; p: number; y: number; base: number };
export function pairedError(rows: { team: number; delta: number }[]) {
  if (!rows.length) return null;
  const mean = sum(rows.map((t) => t.delta)) / rows.length;
  const pools = new Map<number, number>();
  for (const { team, delta } of rows)
    pools.set(team, (pools.get(team) ?? 0) + delta - mean);
  const n = pools.size;
  const se =
    n > 1
      ? Math.sqrt((n / (n - 1)) * sum([...pools.values()].map((x) => x * x))) /
        rows.length
      : null;
  return {
    teams: n,
    mean: round(mean),
    se: se === null ? null : round(se),
    interval:
      se && n >= 10 ? [round(mean - 1.96 * se), round(mean + 1.96 * se)] : null,
  };
}
export function accuracy(rows: Datum[]) {
  if (!rows.length) return null;
  const n = rows.length,
    positive = new Set(rows.filter((t) => t.y).map((t) => t.team)).size;
  const brier = (p: number, y: number) => (p - y) ** 2;
  const comparison = pairedError(
    rows.map(({ team, y, p, base }) => ({
      team,
      delta: brier(p, y) - brier(base, y),
    })),
  );
  assert(comparison);
  if (positive < 10) comparison.interval = null;
  return {
    n,
    positiveTeams: positive,
    observed: sum(rows.map((t) => t.y)),
    expected: round(sum(rows.map((t) => t.p))),
    brier: round(sum(rows.map((t) => brier(t.p, t.y))) / n),
    pooledBrier: round(sum(rows.map((t) => brier(t.base, t.y))) / n),
    comparison,
  };
}
type Exposure = Datum & {
  single: boolean;
  later: boolean;
  endpoint: boolean;
  actual: number;
  estimated: number;
  qualified: boolean;
};
export function people(cases: Case[], model: Model) {
  const { person, actualGivenPerson } = model.fit;
  const data = cases.flatMap(({ team, candidate: { p, o } }) =>
    o.people.map((t, i): Exposure => {
      const r = p.people[i];
      assert(r.id === t.id);
      const f = (name: (typeof localFeatures)[number]) =>
        !!t.x[localFeatures.indexOf(name)];
      return {
        team,
        p: r.robust,
        y: +t.robust,
        base: person.mean,
        actual: +t.actual,
        estimated: r.actual,
        single: f("limited"),
        later: f("later"),
        endpoint: f("claim") || f("partner") || f("incumbent"),
        qualified: o.qualified,
      };
    }),
  );
  const show = (xs: Exposure[]) => ({
    robust: accuracy(xs),
    actual: accuracy(
      xs.map((t) => ({
        ...t,
        y: t.actual,
        p: t.estimated,
        base: person.mean * actualGivenPerson.mean,
      })),
    ),
  });
  const bounds = [0, 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 1];
  return {
    all: show(data),
    later: show(data.filter((t) => t.later)),
    single: show(data.filter((t) => t.single)),
    both: show(data.filter((t) => t.later && t.single)),
    direct: show(data.filter((t) => t.endpoint)),
    other: show(data.filter((t) => !t.endpoint)),
    qualified: show(data.filter((t) => t.qualified)),
    bins: bounds.slice(1).map((end, i) => ({
      end,
      ...show(data.filter((t) => (i === 0 || t.p > bounds[i]) && t.p <= end)),
    })),
  };
}
export function summary(rows: Case[]) {
  const examples = rows.map((r) => r.candidate.o),
    count = (f: (o: (typeof examples)[number]) => number) =>
      sum(examples.map(f));
  const measured = (k: keyof (typeof examples)[number]["y"]) =>
    count((o) => o.y[k]);
  return {
    n: rows.length,
    teams: new Set(rows.map((t) => t.team)).size,
    nonNominee: count((o) => +!o.nominee),
    pass: count((o) => +o.qualified),
    immediate: measured("immediate"),
    gain: measured("gain"),
    harm: measured("harm"),
    first: measured("first"),
    future: measured("future"),
    single: count(
      (o) => +(o.actual.single.delayed + o.actual.single.missed > 0),
    ),
    delayed: count((o) => o.actual.all.delayed),
    missed: count((o) => o.actual.all.missed),
    futureAny: count((o) => o.future),
    robust: measured("robust"),
    unsafe: measured("unsafe"),
    safeGain: measured("safeGain"),
    changedSpend: count((o) => +(o.minutes !== 0)),
    extraMinutes: count((o) => o.minutes),
    predictedPeakSum: round(sum(rows.map((t) => t.candidate.p.peak))),
    predictedGain: round(sum(rows.map((t) => t.candidate.p.gain))),
  };
}
type Review = { team: number; options: Rated[] };
export function headToHead(slots: Review[], a: Mode, b: Mode) {
  const left: Case[] = [],
    right: Case[] = [];
  let different = 0,
    safer = 0,
    worse = 0;
  const delta: { team: number; delta: number }[] = [];
  for (const { team, options } of slots) {
    const u = best(options, a),
      v = best(options, b);
    if (!u || !v) continue;
    left.push({ team, candidate: u });
    right.push({ team, candidate: v });
    different += +(u.o.index !== v.o.index);
    safer += +(u.o.y.robust < v.o.y.robust);
    worse += +(u.o.y.robust > v.o.y.robust);
    delta.push({ team, delta: u.o.y.robust - v.o.y.robust });
  }
  const error = pairedError(delta);
  if (
    error &&
    new Set(delta.filter((t) => t.delta).map((t) => t.team)).size < 10
  )
    error.interval = null;
  return {
    a,
    b,
    different,
    safer,
    worse,
    left: summary(left),
    right: summary(right),
    delta: error,
  };
}
export function assess(model: Model, rows: Sample[]) {
  const slots = rows.flatMap((t) =>
    t.slots.map((s) => ({ team: t.id, options: rank(model.fit, s.options) })),
  );
  const all = slots.flatMap((s) =>
    s.options.map((candidate) => ({ team: s.team, candidate })),
  );
  const multi = slots.filter((s) => s.options.length > 1),
    open = multi.filter((s) => s.options.filter((t) => t.o.open).length >= 2);
  const eligible = multi.filter(
    (s) => s.options.filter((t) => t.o.qualified).length >= 2,
  );
  const qualified = all.filter((t) => t.candidate.o.qualified);
  const grouping = (r: Rated) => r.o.nominee;
  const reasons: Record<string, number> = {};
  for (const { candidate: r } of all)
    reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
  const selected = (mode: Mode) => {
    const teams = new Set<number>(),
      cases: Case[] = [];
    for (const { team, options } of slots) {
      if (teams.has(team)) continue;
      const candidate = best(options, mode);
      if (!candidate) continue;
      teams.add(team);
      if (
        mode === "individual" &&
        approval(model.support[candidate.group]) !== "accept"
      )
        continue;
      cases.push({ team, candidate });
    }
    return { ...summary(cases), proof: cases.length ? proof(cases) : null };
  };
  const gain = optionFeatures.indexOf("gain");
  const oracle = multi.filter(
    (s) =>
      s.options.some((t) => !t.o.nominee && t.o.y.safeGain) &&
      !s.options.find((t) => t.o.nominee)?.o.y.safeGain,
  );
  return {
    people: people(all, model),
    all: summary(all),
    nominees: summary(all.filter((t) => grouping(t.candidate))),
    others: summary(all.filter((t) => !grouping(t.candidate))),
    qualified: summary(qualified),
    qualifiedOthers: summary(qualified.filter((t) => !grouping(t.candidate))),
    priorOnly: summary(qualified.filter((t) => t.candidate.o.nominee)),
    decisions: reasons,
    missedOpportunity: oracle.length,
    differentPredictions: open.filter(
      (s) =>
        new Set(s.options.filter((t) => t.o.open).map((t) => t.p.peak)).size >
        1,
    ).length,
    differentBenefits: open.filter(
      (s) =>
        new Set(s.options.filter((t) => t.o.open).map((t) => t.o.x[gain]))
          .size > 1,
    ).length,
    changedPrior: slots.filter(
      (s) =>
        !s.options.find((t) => t.o.nominee)?.o.qualified &&
        s.options.some((t) => t.o.qualified),
    ).length,
    multiOpen: headToHead(open, "openRisk", "openBenefit"),
    multiPass: headToHead(eligible, "risk", "benefit"),
    firstPerTeam: Object.fromEntries(
      modes.map((mode) => [mode, selected(mode)]),
    ),
  };
}
